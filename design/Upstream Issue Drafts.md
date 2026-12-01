# Upstream Issue Drafts

Drafts for kweinmeister/agentic-trading. Draft 1 was posted with Moncef's OK on 2026-12-01. Anything else needs his review and explicit OK first. No follow-ups or comments without asking.

| Draft | Status |
|---|---|
| 1. Max position size rule rejects SELLs that close a position | Posted 2026-12-01 as https://github.com/kweinmeister/agentic-trading/issues/175 (open, no response yet) |
| 2. deploy_local.sh: Ctrl+C doesn't stop services (relates to #1) | Not posting (Moncef, 2026-12-01). |

---

## Draft 1

**Title:** RiskGuard: max position size rule rejects SELL orders that close an existing position

**Summary**

`check_trade_risk_logic` applies the per-trade max position size to SELLs (`riskguard/rules.py`, "Rule 2 (SELL)", around line 126). A SELL that only reduces or closes an existing long is therefore rejected whenever quantity × price exceeds `max_pos_size`. In practice the risk guard can keep the strategy in a position it's trying to exit, which is the opposite of risk reduction.

**Steps to reproduce**

1. `uv sync`
2. Run:

   ```bash
   uv run python -c "
   from riskguard.rules import check_trade_risk_logic as check
   from common.models import TradeProposal, PortfolioState
   print(check(
       TradeProposal(action='SELL', ticker='TECH', quantity=100, price=101.0),
       PortfolioState(cash=90100, shares=100, total_value=100200),
   ))"
   ```

3. Output: `approved=False reason='Exceeds max position size per trade ($10100.00 > $10000.00)'`

The same happens in the full simulator. With default settings and a fixed market seed it reproduces on day 177: run 500 days with seed 1234 (this fork adds an optional seed; upstream can reproduce with the snippet above). AlphaBot buys 100 at $95.46 on day 124. On day 177 its SELL signal (100 @ $107.13 = $10,712.53) is rejected: "Exceeds max position size per trade ($10712.53 > $10000.00)". The 6 SELL signals after it are rejected the same way (7 in total), so the position is never closed.

More generally, with default settings (100 shares, $10,000 max position size): If AlphaBot buys below $100 and the SELL crossover happens above $100, the exit is rejected. AlphaBot then stays long until the next crossover, because a SELL signal only fires on the crossover day.

**Expected**

A SELL of shares already held (quantity ≤ current shares) reduces exposure, so it shouldn't be blocked by a per-trade *size* limit meant to cap new risk. At minimum it should be allowed, or checked against a separate limit.

**Actual**

The exit is rejected, and the position stays open.

**Suggestion** (happy to send a small PR if this direction works for you)

- Option A: skip the max position size check for SELLs where `quantity <= current_shares` (a pure reduction). Keep the sufficient-shares check.
- Option B: keep the current behaviour but make it explicit with a flag (e.g. `apply_size_limit_to_exits`, default `False`), plus a test for each case.

Either way, add a test in `tests/riskguard/test_rules.py` for "SELL that closes a position above the size cap".

**Environment:** upstream `main` @ `54ce8c6`, Python 3.12, macOS.

---

## Draft 2 (optional)

**Title:** deploy_local.sh: services keep running after the script exits; Ctrl+C doesn't stop them

**Summary**

`deploy_local.sh` starts the three services in the background and exits (`wait` is commented out), so Ctrl+C has nothing to stop. It also calls bare `python`, which only works inside an activated venv, while the README recommends `uv sync`. Issue #1 hit the first part.

**Steps to reproduce**

1. `uv sync` (no activated venv).
2. `./deploy_local.sh`: `python -m riskguard` fails if `python` isn't the venv's interpreter. With a venv activated, the services start, the script returns to the prompt, and Ctrl+C does nothing.

**Expected**

The script stays in the foreground, and Ctrl+C stops all three services.

**Suggestion**

Use `uv run python -m …`, add `trap 'kill $RISKGUARD_PID $ALPHABOT_PID $SIMULATOR_PID' INT TERM EXIT`, and end with `wait`. About 5 lines; no behaviour change otherwise.

---

## Draft 1: final text (2026-12-01)

Re-checked on upstream `main` @ `54ce8c6` (2026-11-25): the snippet prints the output below. Only open/closed issue upstream is #1, so no duplicate.

**Title:** Max position size rule rejects SELLs that close an existing position

**Body:**

> RiskGuard applies the per-trade max position size to SELL orders as well as BUYs (`riskguard/rules.py`, "Rule 2 (SELL)", line 126). A SELL that only closes a position the strategy already holds is rejected whenever quantity × price is above `max_pos_size`. With the default settings (100 shares, $10,000 cap), any exit above $100 is blocked, so the strategy can't leave a position it bought below $100.
>
> **Minimal reproduction** (upstream `main` @ `54ce8c6`, Python 3.12):
>
> ```bash
> uv run python -c "
> from riskguard.rules import check_trade_risk_logic as check
> from common.models import TradeProposal, PortfolioState
> print(check(
>     TradeProposal(action='SELL', ticker='TECH', quantity=100, price=101.0),
>     PortfolioState(cash=90100, shares=100, total_value=100200),
> ))"
> ```
>
> Output: `approved=False reason='Exceeds max position size per trade ($10100.00 > $10000.00)'`
>
> **In a full run** (default settings, 500 days; seed 1234 in a fork that adds an optional market seed): AlphaBot buys 100 at $95.46 on day 124. On day 177 its SELL signal (100 @ $107.13 = $10,712.53) is rejected with the same reason, and so are the 6 SELL signals after it. The position stays open for the rest of the run.
>
> **Expected:** a SELL of shares already held reduces exposure, so it isn't blocked by a size limit meant to cap new risk.
>
> **Actual:** the exit is rejected and the position stays open.
>
> **Possible fixes**, if either fits the intent of the sample:
>
> - Skip the max position size check for SELLs with `quantity <= current shares`, keeping the sufficient-shares check.
> - Or keep the current behaviour but make it explicit with an option such as `apply_size_limit_to_exits` (default off), with a test for each case.
>
> A test in `tests/riskguard/test_rules.py` for "SELL that closes a position above the cap" would cover either.
>
> Found while redesigning the UI in my fork: https://github.com/moncefabad/agentic-trading-redesign
