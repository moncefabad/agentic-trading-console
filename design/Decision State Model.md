# Decision State Model

The shared vocabulary for the timeline, filters, chart markers, copy and tests. Every simulated day ends in exactly one **day state**, and every run in one **run state**.

All of these states come from code paths in `alphabot/agent.py`, `riskguard/rules.py`, `alphabot/a2a_risk_tool.py` and `simulator/main.py`. None of them are invented.

## Day flow

```mermaid
flowchart TD
    D[Day N: new price] --> A{AlphaBot reachable?}
    A -- no --> AU[◇ AlphaBot unavailable]
    A -- yes --> W{Enough history for both SMAs, today and yesterday?}
    W -- no --> WU[· Warming up]
    W -- yes --> S{Crossover?}
    S -- no --> NS[· No signal]
    S -- BUY or SELL --> P{Position allows a trade?}
    P -- no --> H[○ Signal, holding]
    P -- yes --> PR[Proposed]
    PR --> R{RiskGuard reviewed it?}
    R -- no --> RU[◇ RiskGuard unavailable]
    R -- yes --> V{Approved?}
    V -- no --> RJ[✕ Rejected: rule · limit · actual]
    V -- yes --> X{Simulator executed it?}
    X -- yes --> EX[▲ Bought / ▼ Sold]
    X -- no --> NX[! Approved, not executed]
    PR -. malformed reply, unexpected exception .-> ER[! Error]
```

## Day states

Colour tokens are checked on both themes against the surface (`#FFFFFF` / `#0E1116`) and the plot background (`#F6F7F9` / `#151A21`). All pass 4.5:1 as text and 3:1 as graphics (lowest: 5.06:1). Meaning never relies on colour alone: every state has its own glyph and label.

| State | Glyph (chart / badge) | Colour token | When it happens (code path) | Explanation copy (template) | Filter |
|---|---|---|---|---|---|
| **Warming up** | none / dotted ring | `text/secondary` | `calculate_sma` returns None for today's or yesterday's SMA | "Warming up · needs {long} days of prices for the long average (day {n} of {long})." Uses the actual Long SMA value. | No trade |
| **No signal** | none / `·` | `state.quiet` | Both SMAs exist, no crossover (`_generate_signal` → None) | "No signal. Short SMA {s} stayed {above/below} long SMA {l}." | No trade |
| **Signal, already holding** | `○` ring at the price | `state/signal` `#3D6B73` / `#86B7BF` | Signal fired but `_determine_trade_proposal` → None | Subtypes, each with its own copy:<br>• BUY while long: "Signal, already holding · no new trade" / "SMAs crossed upward, but the strategy is already in a position."<br>• SELL while flat: "Signal, nothing to sell · no trade" / "SMAs crossed downward, but the strategy holds no shares."<br>• SELL quantity > shares: "Signal, not enough shares · no trade" / "SMAs crossed downward, but the trade quantity is more than the shares held."<br>• Same as the last rejected proposal: "Signal ignored · repeat of day {d}" / "Same trade RiskGuard rejected on day {d}."<br>• State correction (SELL signal, should-be-long but no shares): "Signal, position corrected · no trade" / "AlphaBot thought it was long but no shares were held, so it reset to flat." | Signals |
| **Bought** | `▲` filled | `state.executed` `#1F5FBF` / `#6FA8FF` | Approved and `execute_trade` succeeded, BUY | "Bought {q} at {price}. Approved by RiskGuard: all {k} rules passed." | Trades |
| **Sold** | `▼` filled | `state.executed` | Same as Bought, SELL | "Sold {q} at {price}. Approved by RiskGuard." | Trades |
| **Rejected** | `✕` | `state.rejected` `#B54708` / `#F59E5B` | RiskGuard returned `approved=false` | Per rule, see Microcopy: "Rejected by RiskGuard · {rule}. {actual} vs {limit}, over by {gap}." | Rejected |
| **RiskGuard unavailable** | `◇` hollow, dashed outline | `state.unavailable` `#5B6472` / `#9AA4B2` | The A2A risk tool failed (timeout, connection error, failed task, malformed reply), so no rules ran | "No risk review. AlphaBot proposed {action} {q} at {price} but couldn't reach RiskGuard, so nothing was executed. This isn't a risk decision." | Problems |
| **AlphaBot unavailable** | `◇` at the price | `state.unavailable` | The simulator's A2A call failed for that day (`a2a_error`) | "No decision. AlphaBot didn't respond on day {n}." | Problems |
| **Approved, not executed** | `!` in a square | `state/error` `#B4235A` / `#F27AA6` | Simulator code paths after an approval, each with its own copy:<br>• `execute_trade` BUY, cost > cash: "Approved, not executed · not enough cash" / "BUY needed ${cost} at execution; cash was ${cash}."<br>• `execute_trade` SELL, quantity > shares: "Approved, not executed · not enough shares" / "SELL of {q} at execution; {held} shares held."<br>• Missing quantity or price: "Approved, not executed · proposal incomplete" / "AlphaBot's approved proposal had no {field}. Open the raw messages."<br>• Unknown action: "Approved, not executed · unknown action" / "Action '{action}' isn't BUY or SELL." | Problems |
| **Error** | `!` | `state.error` | Malformed AlphaBot response, invalid input, any other exception on that day | "Something went wrong on day {n}: {short reason}. Open the raw messages for details." | Problems |

Notes:
- **"Signal, holding" subtypes** are told apart by the new `signal` field plus the portfolio the simulator already has: BUY with shares > 0 means already holding, SELL with shares = 0 means nothing to sell. The rare "same as last rejected" case is labelled as such when the proposal matches.
- **Rejected trades on the SELL side** get an extra line when the SELL would have closed the position: "This SELL would have closed the position. The size cap applies to exits too, so the position stays open." Factual, with no judgement; the logic issue is in `Upstream Issue Drafts.md`.
- **Rules not reached.** RiskGuard stops at the first failing rule (BUY: cash → concentration → size; SELL: shares → size). The trade detail lists the later rules as "not checked" rather than implying they passed.
- **Approved trades** show "all rules passed". Headroom figures (e.g. trade value vs cap) are computed by the simulator from the proposal and the limits, and labelled "computed from the proposal". RiskGuard returns values only for the rule that decided.

## Run states

| State | When | Status line (see Microcopy) | Tone |
|---|---|---|---|
| Ready | Page loaded, no run yet | "Ready. Runs use synthetic prices." | neutral |
| Check | A pre-run warning applies | Warning panel above the Run button | caution (orange token) |
| Streaming | Days arriving over SSE | "Running · day {n} of {N} · {t} trades, {r} rejected" plus a progress bar and Cancel | neutral |
| Cancelled | User pressed Cancel | "Cancelled at day {n} of {N}. Results so far are shown." | neutral |
| Completed | All days have a state, none are Problems | "Completed · {N} days · {t} trades, {r} rejected" | neutral (no success green) |
| Completed, no trades | As above with 0 trades | The zero-trade explanation (see Microcopy) | caution |
| Completed with errors | ≥1 day in Problems | "Completed with errors · {k} days had no risk review (RiskGuard unavailable)" | error token |
| Failed to start | AlphaBot unreachable before day 1, or invalid parameters | "Couldn't start: …" with the fix | error token |

## Data each state needs

| Field | Source | Status |
|---|---|---|
| `signal` (`BUY`/`SELL`/null), `short_sma`, `long_sma` | AlphaBot → `TradeOutcome`, optional | Approved (option B) |
| `rule`, `limit`, `actual` | RiskGuard → `RiskCheckResult`, optional, passed through in `TradeOutcome` | Approved (option B) |
| Risk review completed or unavailable | `review: "unavailable"` from the A2A risk tool's failure paths, passed through by AlphaBot | Approved (D1) |
| Warming up vs no signal | Simulator: today's and yesterday's SMAs, which it computes with the same function | No contract change |
| Executed / not executed, portfolio before and after | Simulator | No contract change |
| Raw A2A request and response per day | Simulator: the payload it sends and the artifact it receives | No contract change |

Not visible without a further change: the inner AlphaBot↔RiskGuard A2A messages. The inspector will show the Simulator↔AlphaBot exchange in full, and the RiskGuard verdict as AlphaBot reported it.

## Accessible names

Screen readers hear the label, never the glyph. Markers, timeline rows, table cells and badges all use the same names.

| State | Accessible name | Marker example (`aria-label`) |
|---|---|---|
| Warming up | "Warming up" | — (no marker) |
| No signal | "No signal" | — (no marker) |
| Signal, already holding | "Signal, already holding" (or the subtype label) | "Signal, already holding, day 186" |
| Bought | "Bought" | "Bought 100 at $98.42, day 38" |
| Sold | "Sold" | "Sold 100 at $92.00, day 44" |
| Rejected | "Rejected" | "Rejected SELL, max trade size, day 177" |
| RiskGuard unavailable | "RiskGuard unavailable" | "RiskGuard unavailable, no risk review, day 97" |
| AlphaBot unavailable | "AlphaBot unavailable" | "AlphaBot unavailable, day 143" |
| Approved, not executed | "Approved, not executed" | "Approved, not executed, not enough cash, day 120" |
| Error | "Error" | "Error, day 131" |

- Glyphs next to a visible label are `aria-hidden`.
- Timeline rows are buttons whose name reads: state, day, title, reason.
- Figma variant names drop commas (e.g. `Signal already holding`), because commas separate variant properties. Visible labels keep them.

### Decision D1 (resolved 2026-12-01): how the simulator knows a risk review didn't happen

**Resolution:** Option 2. The optional field `review: "unavailable"` is set where AlphaBot's call to RiskGuard fails. There is no error-text matching. Tests (Phase 4): stop RiskGuard, and every affected day must end as "RiskGuard unavailable", never "Rejected", with the run status "Completed with errors". Same for AlphaBot being down.

The options as considered:

Today a RiskGuard outage arrives as a normal `REJECTED`, with the error inside the reason text.

- **Option 1: the simulator classifies.** Match the known failure prefixes that `a2a_risk_tool.py` writes ("Timeout Error:", "A2A SDK Error:", "RiskGuard execution failed", "Malformed response from RiskGuard", "A2A protocol error", "A2A Client Error:"). No contract change, tested against those exact strings. Brittle: any wording change upstream silently turns outages back into rejections.
- **Option 2 (recommended): one more optional field.** The A2A risk tool's failure paths set `review: "unavailable"` on the result. AlphaBot passes it through, and the simulator maps it to the "RiskGuard unavailable" state.
  - Strategy and risk logic stay the same: AlphaBot still treats the trade as not approved.
  - It defaults to empty and is covered by tests.
  - ~~The simulator also keeps Option 1's prefix match as a fallback for older agents.~~ Dropped: no error-text matching at all.
