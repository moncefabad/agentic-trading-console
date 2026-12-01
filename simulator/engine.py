"""Day-by-day simulation engine that explains every decision.

Added by Moncef Abad, 2026. Runs the same loop as ``run_simulation_async``
(same market, same A2A calls, same execution rules) but yields one structured
record per day: the state from the decision state model, the signal and SMAs,
the proposal, RiskGuard's verdict, execution, the portfolio before and after,
and the raw A2A request and response. The legacy ``POST /run_simulation``
path is left untouched.
"""

import logging
import uuid
from collections.abc import AsyncIterator, Callable
from typing import Any

import httpx
from a2a.client import A2ACardResolver, ClientConfig, ClientFactory
from a2a.helpers import get_data_parts, new_data_part
from a2a.types import Message as A2AMessage
from a2a.types import Role, SendMessageRequest, TaskState

from common.models import AlphaBotTaskPayload
from common.models import PortfolioState as CommonPortfolioState
from common.utils.indicators import calculate_sma

from . import wording
from .inprocess import CURRENT_DAY, RISKGUARD_OUTAGE_FROM_DAY
from .market import MarketDataSimulator
from .portfolio import PortfolioState, TradeAction

logger = logging.getLogger("SimulatorEngine")

PROBLEM_STATES = {
    "riskguard_unavailable",
    "alphabot_unavailable",
    "approved_not_executed",
    "error",
}
WARMUP_MARKERS = ("calculating SMAs", "Not enough history", "insufficient market data")


class FailedToStartError(Exception):
    """AlphaBot could not be reached before the first simulated day."""


class AlphaBotCallError(Exception):
    """A single day's A2A call to AlphaBot failed."""

    def __init__(self, kind: str, detail: str) -> None:
        """Store the failure kind ('unavailable' or 'error') and detail."""
        super().__init__(detail)
        self.kind = kind
        self.detail = detail


async def _send(
    client: Any, payload: AlphaBotTaskPayload, session_id: str
) -> dict[str, Any]:
    """Send one day's payload to AlphaBot and return its TradeOutcome data."""
    message = A2AMessage(
        message_id=f"msg-{uuid.uuid4().hex[:8]}",
        role=Role.ROLE_USER,
        parts=[new_data_part(payload.model_dump(mode="json"))],
        context_id=session_id,
    )
    try:
        stream = client.send_message(SendMessageRequest(message=message))
        async for event in stream:
            parts = None
            if event.HasField("message"):
                parts = event.message.parts
            elif (
                event.HasField("artifact_update")
                and event.artifact_update.artifact.name == "response"
            ):
                parts = event.artifact_update.artifact.parts
            elif event.HasField("task"):
                art = next(
                    (a for a in event.task.artifacts if a.name == "response"), None
                )
                if art:
                    parts = art.parts
                elif event.task.status.state == TaskState.TASK_STATE_FAILED:
                    raise AlphaBotCallError("error", "AlphaBot's task failed")
            elif (
                event.HasField("status_update")
                and event.status_update.status.state == TaskState.TASK_STATE_FAILED
            ):
                raise AlphaBotCallError("error", "AlphaBot's task failed")
            if parts is not None:
                data = get_data_parts(parts)
                if not data:
                    raise AlphaBotCallError("error", "reply missing the decision")
                return dict(data[0])
    except AlphaBotCallError:
        raise
    except Exception as e:  # network, timeout, protocol
        raise AlphaBotCallError("unavailable", f"{type(e).__name__}: {e}") from e
    raise AlphaBotCallError("error", "reply missing the decision")


def _classify(
    outcome: dict[str, Any], before: dict[str, Any], qty: int
) -> tuple[str, str | None]:
    """Map AlphaBot's TradeOutcome to (state, subtype) without executing anything."""
    status = outcome.get("status")
    reason = outcome.get("reason") or ""
    if status == "APPROVED":
        return ("approved", None)
    if status == "REJECTED":
        review = outcome.get("review")
        if review == "unavailable":
            return ("riskguard_unavailable", None)
        if review == "error":
            return ("error", "riskguard_error")
        return ("rejected", None)
    if status == "NO_ACTION":
        if any(m in reason for m in WARMUP_MARKERS):
            return ("warming_up", None)
        if reason.startswith("State correction"):
            return ("signal_no_trade", "corrected")
        signal = outcome.get("signal")
        if signal:
            if signal == "BUY":
                return (
                    "signal_no_trade",
                    "already_holding" if before["shares"] > 0 else "repeat",
                )
            if before["shares"] == 0:
                return ("signal_no_trade", "nothing_to_sell")
            if before["shares"] < qty:
                return ("signal_no_trade", "not_enough_shares")
            return ("signal_no_trade", "repeat")
        if "Signal generated" in reason:
            return (
                "signal_no_trade",
                "already_holding" if before["shares"] > 0 else "nothing_to_sell",
            )
        return ("no_signal", None)
    return ("error", "unexpected_status")


def _snapshot(p: PortfolioState) -> dict[str, Any]:
    return {"cash": p.cash, "shares": p.shares, "value": p.total_value}


def _execute(
    portfolio: PortfolioState, proposal: dict[str, Any], price_now: float
) -> tuple[bool, str | None]:
    """Apply an approved proposal exactly as the legacy loop does."""
    action, qty, price = (
        proposal.get("action"),
        proposal.get("quantity"),
        proposal.get("price"),
    )
    if not action or qty is None or price is None:
        return (False, "incomplete")
    upper = str(action).upper()
    if upper not in ("BUY", "SELL"):
        return (False, "unknown_action")
    ok = portfolio.execute_trade(
        TradeAction.BUY if upper == "BUY" else TradeAction.SELL, int(qty), float(price)
    )
    if not ok:
        return (False, "not_enough_cash" if upper == "BUY" else "not_enough_shares")
    portfolio.update_valuation(price_now)
    return (True, None)


def summarize(
    records: list[dict[str, Any]],
    params: dict[str, Any],
    *,
    seed: int,
    cancelled: bool,
    environment: str,
) -> dict[str, Any]:
    """Build the run summary, status line and headline finding."""
    counts = {s: 0 for s in wording.STATE_LABELS}
    for r in records:
        counts[r["state"]] += 1
    trades = counts["bought"] + counts["sold"]
    problems = sum(counts[s] for s in PROBLEM_STATES)
    final = (
        records[-1]["portfolio_after"]
        if records
        else {
            "cash": params["sim_initial_cash"],
            "shares": 0,
            "value": params["sim_initial_cash"],
        }
    )
    initial = params["sim_initial_cash"]
    n_req, n_done = params["sim_days"], len(records)
    cap, qty = params["riskguard_max_pos_size"], params["alphabot_trade_qty"]
    title, detail, state, finding = "", "", "completed", None
    finding_day: int | None = None

    if cancelled:
        state = "cancelled"
        title = f"Cancelled at day {n_done} of {n_req}."
        detail = "Results so far are shown."
    elif problems:
        state = "completed_with_errors"
        rg = [r for r in records if r["state"] == "riskguard_unavailable"]
        ab = [r for r in records if r["state"] == "alphabot_unavailable"]
        if rg:
            title = f"Completed with errors · {len(rg)} day{'s' if len(rg) != 1 else ''} had no risk review"
            if environment == "demo":
                detail = f"RiskGuard didn't respond from day {rg[0]['day']}. {len(rg)} proposal{'s were' if len(rg) != 1 else ' was'} never reviewed, so nothing was executed for {'them' if len(rg) != 1 else 'it'}. Run again with the same seed."
            else:
                detail = (
                    f"RiskGuard was unavailable from day {rg[0]['day']}. {len(rg)} proposal{'s were' if len(rg) != 1 else ' was'} never reviewed, so nothing was executed for {'them' if len(rg) != 1 else 'it'}. "
                    f"Check RiskGuard at {params.get('riskguard_url', 'http://127.0.0.1:8080')} (uv run python -m riskguard), then run again with the same seed."
                )
        elif ab:
            title = f"Completed with errors · AlphaBot didn't respond on {len(ab)} day{'s' if len(ab) != 1 else ''}"
            detail = (
                f"No decision was made for those days, starting day {ab[0]['day']}."
                + (
                    ""
                    if environment == "demo"
                    else f" Check AlphaBot at {params.get('alphabot_url', 'http://127.0.0.1:8081')} (uv run python -m alphabot)."
                )
            )
        else:
            title = f"Completed with errors · {problems} day{'s' if problems != 1 else ''} need attention"
            detail = "Filter by Problems to see them."
    elif trades == 0:
        state = "completed_no_trades"
        title = f"Completed · {n_done} days · no trades"
        buys = [
            r
            for r in records
            if r["state"] == "rejected" and r["proposal"]["action"] == "BUY"
        ]
        if buys and all(
            (r["risk"] or {}).get("rule") == "max_position_size" for r in buys
        ):
            threshold = cap / qty if qty else 0.0
            prices = [r["price"] for r in records]
            if min(prices) > threshold:
                detail = f"The price stayed above {wording.money(threshold, cents=True)} the whole run, so every BUY was over the {wording.money(cap)} cap."
            else:
                last_below = max(i for i, p in enumerate(prices) if p <= threshold)
                from_day = (
                    records[last_below + 1]["day"]
                    if last_below + 1 < len(records)
                    else None
                )
                if from_day is not None and from_day <= buys[0]["day"]:
                    detail = f"From day {from_day} the price was above {wording.money(threshold, cents=True)}, so every BUY was over the {wording.money(cap)} cap."
                else:
                    detail = f"Every BUY signal came when the price was above {wording.money(threshold, cents=True)}, so each was over the {wording.money(cap)} cap."
        elif buys:
            detail = f"RiskGuard rejected all {len(buys)} BUY signal{'s' if len(buys) != 1 else ''}. Open them for the rule and the numbers."
        elif counts["signal_no_trade"]:
            detail = f"There {'were' if counts['signal_no_trade'] != 1 else 'was'} {counts['signal_no_trade']} signal{'s' if counts['signal_no_trade'] != 1 else ''}, but none led to a trade."
        else:
            detail = "The SMAs never crossed after warm-up."
    else:
        title = f"Completed · {n_done} days · {trades} trade{'s' if trades != 1 else ''}, {counts['rejected']} rejected by RiskGuard"
        detail = f"Seed {seed}. Same seed and settings replay this run."
        executed = [r for r in records if r["state"] in ("bought", "sold")]
        last = executed[-1]
        if last["state"] == "bought":
            after = [
                r
                for r in records
                if r["day"] > last["day"]
                and r["state"] == "rejected"
                and r["proposal"]["action"] == "SELL"
            ]
            if after and all(
                (r["risk"] or {}).get("rule") == "max_position_size" for r in after
            ):
                state = "completed_with_finding"
                n = len(after)
                finding = f"Finding: from day {last['day']} the position stayed open. {'All ' + str(n) + ' SELL signals were' if n != 1 else 'The SELL signal was'} over the {wording.money(cap)} cap."
                detail = finding
                finding_day = last["day"]
    return {
        "state": state,
        "title": title,
        "detail": detail,
        "finding": finding,
        "finding_day": finding_day,
        "seed": seed,
        "days_requested": n_req,
        "days_completed": n_done,
        "counts": counts,
        "trades": trades,
        "rejected": counts["rejected"],
        "problems": problems,
        "signals": counts["signal_no_trade"],
        "final": final,
        "change": final["value"] - initial,
        "initial_cash": initial,
    }


async def run(
    params: dict[str, Any],
    *,
    seed: int,
    alphabot_url: str,
    http_client: httpx.AsyncClient | None = None,
    environment: str = "local",
    is_cancelled: Callable[[], Any] | None = None,
    riskguard_outage_from_day: int | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Yield {'type': 'start'|'day'|'end', ...} events for one simulation run.

    Raises FailedToStartError if AlphaBot can't be reached before day 1.
    """
    portfolio = PortfolioState(cash=params["sim_initial_cash"])
    market = MarketDataSimulator(
        initial_price=params["sim_initial_price"],
        volatility=params["sim_volatility"],
        trend=params["sim_trend"],
        history_size=params["alphabot_long_sma"] + 20,
        seed=seed,
    )
    own_client = http_client is None
    http = http_client or httpx.AsyncClient()
    records: list[dict[str, Any]] = []
    cancelled = False
    RISKGUARD_OUTAGE_FROM_DAY.set(riskguard_outage_from_day)
    try:
        try:
            card = await A2ACardResolver(
                httpx_client=http, base_url=alphabot_url
            ).get_agent_card()
            client = ClientFactory(config=ClientConfig(httpx_client=http)).create(card)
        except Exception as e:
            raise FailedToStartError(f"{type(e).__name__}: {e}") from e
        session_id = f"sim-session-{uuid.uuid4().hex[:8]}"
        yield {
            "type": "start",
            "seed": seed,
            "days": params["sim_days"],
            "params": params,
            "session_id": session_id,
        }
        prev: dict[str, Any] | None = None
        for day in range(1, params["sim_days"] + 1):
            if is_cancelled and await is_cancelled():
                cancelled = True
                break
            price = market.next_price()
            history = market.get_historical_prices()
            sma_short = calculate_sma(history, params["alphabot_short_sma"])
            sma_long = calculate_sma(history, params["alphabot_long_sma"])
            portfolio.update_valuation(price)
            before = _snapshot(portfolio)
            payload = AlphaBotTaskPayload(
                historical_prices=history,
                current_price=price,
                portfolio_state=CommonPortfolioState(
                    cash=portfolio.cash,
                    shares=portfolio.shares,
                    total_value=portfolio.total_value,
                ),
                day=day,
                short_sma_period=params["alphabot_short_sma"],
                long_sma_period=params["alphabot_long_sma"],
                trade_quantity=params["alphabot_trade_qty"],
                riskguard_url=params["riskguard_url"],
                max_pos_size=params["riskguard_max_pos_size"],
                max_concentration=params["riskguard_max_concentration"] / 100.0,
            )
            record: dict[str, Any] = {
                "day": day,
                "price": price,
                "sma_short": sma_short,
                "sma_long": sma_long,
                "prev_sma_short": prev["sma_short"] if prev else None,
                "prev_sma_long": prev["sma_long"] if prev else None,
                "portfolio_before": before,
                "a2a": {"request": payload.model_dump(mode="json")},
            }
            CURRENT_DAY.set(day)
            try:
                outcome = await _send(client, payload, session_id)
            except AlphaBotCallError as e:
                if not records and e.kind == "unavailable":
                    raise FailedToStartError(e.detail) from e
                record.update(
                    state="alphabot_unavailable"
                    if e.kind == "unavailable"
                    else "error",
                    subtype=None,
                    signal=None,
                    proposal=None,
                    risk=None,
                    executed=False,
                    exec_issue=None,
                    error_detail=e.detail if e.kind == "error" else None,
                    raw_reason=e.detail,
                )
                record["a2a"]["response"] = {"error": e.detail}
            else:
                record["a2a"]["response"] = outcome
                proposal = outcome.get("trade_proposal")
                if proposal:
                    proposal = {
                        **proposal,
                        "value": float(proposal["quantity"]) * float(proposal["price"]),
                    }
                state, subtype = _classify(
                    outcome, before, params["alphabot_trade_qty"]
                )
                executed, issue = False, None
                if state == "approved":
                    executed, issue = _execute(portfolio, proposal or {}, price)
                    action = str((proposal or {}).get("action") or "").upper()
                    state = (
                        ("bought" if action == "BUY" else "sold")
                        if executed
                        else "approved_not_executed"
                    )
                risk = None
                if proposal:
                    risk = {
                        "approved": outcome.get("status") == "APPROVED",
                        "reason": outcome.get("reason"),
                        "rule": outcome.get("rule"),
                        "limit": outcome.get("limit"),
                        "actual": outcome.get("actual"),
                        "review": outcome.get("review"),
                    }
                record.update(
                    state=state,
                    subtype=subtype,
                    signal=outcome.get("signal")
                    or ((proposal or {}).get("action") if proposal else None),
                    proposal=proposal,
                    risk=risk,
                    executed=executed,
                    exec_issue=issue,
                    error_detail="RiskGuard's reply couldn't be used"
                    if subtype == "riskguard_error"
                    else (
                        "unexpected reply from AlphaBot" if state == "error" else None
                    ),
                    raw_reason=outcome.get("reason"),
                )
            portfolio.update_valuation(price)
            after = _snapshot(portfolio)
            record["portfolio_after"] = after
            record["cash_flow"] = after["cash"] - before["cash"]
            record["label"] = (
                wording.STATE_LABELS[record["state"]]
                if record["state"] != "signal_no_trade"
                else wording.SIGNAL_SUBTYPE_LABELS[
                    record.get("subtype") or "already_holding"
                ]
            )
            record["title"], record["reason"] = wording.day_copy(record, params)
            records.append(record)
            prev = record
            yield {"type": "day", "record": record}
    finally:
        if own_client:
            await http.aclose()
    yield {
        "type": "end",
        "summary": summarize(
            records, params, seed=seed, cancelled=cancelled, environment=environment
        ),
    }
