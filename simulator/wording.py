"""User-facing copy for day states and run summaries.

Added by Moncef Abad, 2026. One place for every string the redesigned UI shows
about a decision, so the timeline, trade detail, CSV export and tests agree.
See design/Microcopy.md and design/Decision State Model.md.
"""

from typing import Any

STATE_LABELS: dict[str, str] = {
    "warming_up": "Warming up",
    "no_signal": "No signal",
    "signal_no_trade": "Signal, already holding",
    "bought": "Bought",
    "sold": "Sold",
    "rejected": "Rejected",
    "riskguard_unavailable": "RiskGuard unavailable",
    "alphabot_unavailable": "AlphaBot unavailable",
    "approved_not_executed": "Approved, not executed",
    "error": "Error",
}

SIGNAL_SUBTYPE_LABELS: dict[str, str] = {
    "already_holding": "Signal, already holding",
    "nothing_to_sell": "Signal, nothing to sell",
    "not_enough_shares": "Signal, not enough shares",
    "repeat": "Signal ignored",
    "corrected": "Signal, position corrected",
}

RULE_NAMES: dict[str, str] = {
    "max_position_size": "Max trade size",
    "max_concentration": "Max concentration",
    "sufficient_cash": "Enough cash",
    "sufficient_shares": "Enough shares",
    "valid_proposal": "Valid proposal",
    "positive_quantity_and_price": "Positive quantity and price",
    "positive_portfolio_value": "Positive portfolio value",
    "known_action": "Known action",
}

# Rules RiskGuard checks, in order, per action (riskguard/rules.py).
RULE_ORDER: dict[str, list[str]] = {
    "BUY": ["sufficient_cash", "max_concentration", "max_position_size"],
    "SELL": ["sufficient_shares", "max_position_size"],
}


def money(value: float, cents: bool = False) -> str:
    """Format dollars: $10,469 (or $104.69 with cents). Negative uses a true minus."""
    sign = "−" if value < 0 else ""
    amount = abs(value)
    return f"{sign}${amount:,.2f}" if cents else f"{sign}${amount:,.0f}"


def signed_money(value: float) -> str:
    """Format a change with an explicit sign: +$8,949 / −$9,546."""
    return ("+" if value > 0 else "") + money(value)


def percent(fraction: float, digits: int = 1) -> str:
    """Format a 0–1 fraction as a percentage."""
    return f"{fraction * 100:.{digits}f}%"


def rule_values(
    rule: str, limit: float | None, actual: float | None
) -> tuple[str, str]:
    """Return (limit, actual) in the rule's own words."""
    if limit is None or actual is None:
        return ("—", "—")
    if rule == "max_concentration":
        return (f"limit {percent(limit)}", f"actual {percent(actual)}")
    if rule == "sufficient_cash":
        return (f"needs {money(actual)}", f"has {money(limit)}")
    if rule == "sufficient_shares":
        return (f"needs {actual:,.0f} shares", f"holds {limit:,.0f}")
    return (f"limit {money(limit)}", f"actual {money(actual)}")


def over_by(rule: str, limit: float, actual: float) -> str:
    """Describe how far a rejected proposal exceeded its limit."""
    if rule == "max_concentration":
        return f"Over by {(actual - limit) * 100:.1f} pts"
    if rule == "sufficient_cash":
        return f"Short by {money(actual - limit)}"
    if rule == "sufficient_shares":
        return f"Short by {actual - limit:,.0f} shares"
    gap = actual - limit
    return (
        f"Over by {money(gap)} ({gap / limit * 100:.1f}%)"
        if limit
        else f"Over by {money(gap)}"
    )


def day_copy(record: dict[str, Any], params: dict[str, Any]) -> tuple[str, str]:
    """Return (title, reason) for a day record."""
    state = record["state"]
    long_sma = params["alphabot_long_sma"]
    short_period, long_period = (
        params["alphabot_short_sma"],
        params["alphabot_long_sma"],
    )
    proposal = record.get("proposal") or {}
    risk = record.get("risk") or {}
    action = proposal.get("action")
    qty = int(proposal.get("quantity") or 0)
    price = float(proposal.get("price") or 0.0)
    trade = f"{action} {qty} @ {money(price, cents=True)}" if action else ""
    rules_total = len(RULE_ORDER.get(action or "", []))

    if state == "warming_up":
        day = min(record["day"], long_sma)
        return (
            "Warming up",
            f"Needs {long_sma} days of prices for the long average (day {day} of {long_sma}).",
        )
    if state == "no_signal":
        s, lg = record.get("sma_short"), record.get("sma_long")
        if s is None or lg is None:
            return ("No signal", "The averages aren't ready yet.")
        side = "above" if s > lg else "below"
        return (
            "No signal",
            f"SMA {short_period} {s:.2f} stayed {side} SMA {long_period} {lg:.2f}.",
        )
    if state == "signal_no_trade":
        sub = record.get("subtype") or "already_holding"
        title = SIGNAL_SUBTYPE_LABELS[sub] + (
            " · no new trade" if sub == "already_holding" else " · no trade"
        )
        reasons = {
            "already_holding": "SMAs crossed upward, but the strategy is already in a position.",
            "nothing_to_sell": "SMAs crossed downward, but the strategy holds no shares.",
            "not_enough_shares": "SMAs crossed downward, but the trade quantity is more than the shares held.",
            "repeat": "Same trade RiskGuard rejected before, so AlphaBot didn't propose it again.",
            "corrected": "AlphaBot thought it was long but no shares were held, so it reset to flat.",
        }
        if sub == "repeat":
            title = "Signal ignored · repeat of a rejected trade"
        return (title, reasons[sub])
    if state in ("bought", "sold"):
        verb = "Bought" if state == "bought" else "Sold"
        return (
            f"{verb} {qty} @ {money(price, cents=True)}",
            f"RiskGuard approved: {rules_total} of {rules_total} rules passed.",
        )
    if state == "rejected":
        rule = risk.get("rule")
        name = RULE_NAMES.get(rule or "", "Risk rule")
        if rule and risk.get("limit") is not None and risk.get("actual") is not None:
            limit, actual = float(risk["limit"]), float(risk["actual"])
            if rule in ("max_position_size",):
                reason = f"{trade} = {money(actual)} · cap {money(limit)} · {over_by(rule, limit, actual).lower()}"
            elif rule == "max_concentration":
                reason = f"{trade} · holding would be {percent(actual)} · limit {percent(limit)}"
            elif rule == "sufficient_cash":
                reason = f"{trade} costs {money(actual)} · cash {money(limit)}"
            else:
                reason = f"{trade} · holds {limit:,.0f} shares"
        else:
            reason = f"{trade} · {risk.get('reason') or record.get('raw_reason', '')}"
        if (
            action == "SELL"
            and rule == "max_position_size"
            and qty
            and record["portfolio_before"]["shares"] <= qty
        ):
            reason += ". Position stays open."
        return (f"Rejected · {name}", reason)
    if state == "riskguard_unavailable":
        return (
            "RiskGuard unavailable · no risk review",
            f"Proposed {trade}. Nothing executed. Not a risk decision.",
        )
    if state == "alphabot_unavailable":
        return (
            "AlphaBot unavailable · no decision",
            f"AlphaBot didn't respond on day {record['day']}.",
        )
    if state == "approved_not_executed":
        issue = record.get("exec_issue")
        before = record["portfolio_before"]
        if issue == "not_enough_cash":
            return (
                "Approved, not executed · not enough cash",
                f"BUY needed {money(qty * price)} at execution; cash was {money(before['cash'])}.",
            )
        if issue == "not_enough_shares":
            return (
                "Approved, not executed · not enough shares",
                f"SELL of {qty} at execution; {before['shares']} shares held.",
            )
        if issue == "unknown_action":
            return (
                "Approved, not executed · unknown action",
                f"Action '{action}' isn't BUY or SELL.",
            )
        return (
            "Approved, not executed · proposal incomplete",
            "AlphaBot's approved proposal was missing a quantity or price. Open the raw messages.",
        )
    detail = record.get("error_detail") or "the reply couldn't be read"
    return ("Error · " + detail, "Open the raw messages for details.")
