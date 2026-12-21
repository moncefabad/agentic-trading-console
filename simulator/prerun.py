"""Server-side copy of the pre-run check in static/js/prerun.js, for the default settings.

Added by Moncef Abad, 2026. The browser renders this warning from JavaScript, which pushed the
form down after first paint (layout shift) and delayed the largest paint. Rendering the same card
in the HTML removes both. tests/simulator/test_prerun_parity.py runs the JavaScript against this
module so the two cannot drift.
"""

from __future__ import annotations

import math
from typing import Any


def money(value: float, cents: bool = False) -> str:
    """Format like format.js: true minus, thousands separators, optional cents."""
    sign = "−" if value < 0 else ""
    return f"{sign}${abs(value):,.{2 if cents else 0}f}"


def _qty_fix(cap: float, start: float) -> int:
    return math.floor(cap / (1.5 * start))


def _cap_fix(qty: float, start: float) -> int:
    return math.ceil((1.5 * qty * start) / 1000) * 1000


def _qty_maths(q: int, cap: float) -> dict[str, Any]:
    shown = math.floor((cap / q) * 2) / 2
    fit = math.floor((cap / q) * 100) / 100
    return {"fit": fit, "text": f"{q} × {money(shown, True)} = {money(q * shown)}"}


def prerun_checks(qty: float, cap: float, start: float, cash: float) -> dict[str, Any]:
    """Cards and field warnings for these settings (same rules as prerunChecks in prerun.js)."""
    cards: list[dict[str, Any]] = []
    warnings: dict[str, str] = {}
    if qty >= 1 and cap > 0 and start > 0:
        t = cap / qty
        if t <= 1.5 * start:
            from_start = t <= start
            fixes: list[str] = []
            maths: list[str] = []
            q = _qty_fix(cap, start)
            if 1 <= q < qty:
                m = _qty_maths(q, cap)
                fixes.append(f"Set quantity to {q}")
                maths.append(f"Set quantity to {q}: {m['text']}, room for a 50% rise.")
            c = _cap_fix(qty, start)
            if c > cap:
                fixes.append(f"Raise cap to {money(c)}")
                maths.append(f"Raise cap to {money(c)}: {int(qty)} × {money(c / qty, True)} = {money(c)}.")
            body = (
                f"With {int(qty)} shares and a {money(cap)} cap, any BUY above {money(t, True)} is over the cap. "
                + (
                    f"The price starts at {money(start, True)}."
                    if from_start
                    else f"That's {(t / start - 1) * 100:.1f}% above the {money(start, True)} starting price."
                )
            )
            cards.append(
                {
                    "kind": "cap_start" if from_start else "cap_later",
                    "title": f"BUYs above {money(t, True)} will be rejected",
                    "body": body,
                    "fixes": fixes,
                    "maths": "  ".join(maths),
                }
            )
            warnings["alphabot_trade_qty"] = (
                f"Check: {int(qty)} × {money(start, True)} = {money(qty * start)}, already at the cap."
                if from_start
                else f"Check: BUYs above {money(t, True)} will be over the cap."
            )
            warnings["riskguard_max_pos_size"] = "Check: any trade worth more is rejected. Applies to BUYs and SELLs."
    if qty >= 1 and start > 0 and cash >= 0 and qty * start > cash:
        q = math.floor(cash / start)
        cards.append(
            {
                "kind": "cash",
                "title": f"BUYs above {money(cash / qty, True)} will be rejected for lack of cash",
                "body": f"One trade costs {money(qty * start)} at the starting price, more than the {money(cash)} starting cash.",
                "fixes": [f"Set quantity to {q}"] if q >= 1 else [],
                "maths": f"Set quantity to {q}: {q} × {money(start, True)} = {money(q * start)}, within starting cash." if q >= 1 else "",
            }
        )
    return {"cards": cards, "warnings": warnings}
