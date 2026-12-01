# Microcopy

Voice: plain, specific, calm. Numbers before adjectives. No hype, no exclamation marks, no "profit". Name the agent that acted. Say what happened, then what to do, if anything.

Formatting rules:
- **Money:** `$10,469` for values of $1,000 or more; `$104.69` for prices.
- **Percentages:** one decimal (`54.2%`).
- **Signs:** always shown on changes (`+$469`, `−$1,210`). Use a true minus `−`, not a hyphen.
- **Figures:** tabular numerals everywhere.

## Persistent label

- `Simulated · synthetic data · seed 1234`
- Before the first run: `Simulated · synthetic data`

## Run status line

| State | Copy |
|---|---|
| Ready | Ready. Runs use synthetic prices, not market data. |
| Streaming | Running · day 143 of 500 · 2 trades, 1 rejected |
| Cancelling | Stopping after day 143… |
| Cancelled | Cancelled at day 143 of 500. Results so far are shown. |
| Completed | Completed · 500 days · 6 trades, 2 rejected by RiskGuard |
| Completed, no trades | Completed · 500 days · no trades. RiskGuard rejected all 3 BUY signals: each was over the $10,000 trade size cap. *(when the cause is rejections)* |
| | Completed · 100 days · no trades. The SMAs never crossed after warm-up. *(when there were no signals)* |
| Completed with errors | Completed with errors · 12 days had no risk review because RiskGuard was unavailable. |
| Failed to start (AlphaBot) | Couldn't start: AlphaBot isn't responding at http://127.0.0.1:8081. Start it with `python -m alphabot`, then run again. |
| Failed to start (parameters) | Couldn't start: 2 settings need fixing. *(focus moves to the first field)* |

## Pre-run check (setup)

Shown above the Run button when a setting will block trades. The run is still allowed.

**Trade size vs cap.** It triggers when `cap ÷ quantity` (the price above which every trade is over the cap) is at or below 1.5 × the starting price, so it also catches caps the price only reaches later. Two cases:

- *From the start* (threshold ≤ starting price):

> **Most BUYs will be rejected.** With 100 shares and a $10,000 cap, any BUY above $100.00 is over the cap. The price starts at $100.00.
>
> [Set quantity to 66] [Raise cap to $15,000] [Run anyway]

The fixes allow a 50% rise from the starting price:
- quantity = ⌊cap ÷ (1.5 × start)⌋;
- cap = ⌈1.5 × quantity × start⌉, rounded up to the next $1,000.

- *Later* (threshold above the start but within +50%):

> **BUYs above $112.50 will be rejected.** With 80 shares and a $9,000 cap, any BUY above $112.50 is over the cap. That's 12.5% above the $100.00 starting price.
>
> [Set quantity to 60] [Raise cap to $12,000] [Run anyway]

The maths stays visible under the buttons, e.g. "Set quantity to 66: 66 × $151.50 = $9,999, room for a 50% rise. Raise cap to $15,000: 100 × $150.00 = $15,000."

After a fix is applied: "Quantity set to 66. 66 × $151.50 = $9,999. BUYs fit the $10,000 cap up to $151.51." Includes an [Undo] link.

**Post-run, zero trades caused by the cap.** Name the day and the threshold:
- If the price crossed the threshold during the run: "From day {d} the price was above ${t}, so every BUY was over the ${cap} cap."
- If it was above the threshold all run (real example, seed 10, 150 days): "The price stayed above $100.00 the whole run, so every BUY was over the $10,000 cap."

**Other checks:**
- **Cash:** "One trade costs $12,000 at the starting price, more than the $10,000 starting cash. Every BUY will be rejected for insufficient cash."
- **SMA order:** "The short SMA (40) should be shorter than the long SMA (10). Crossovers will be inverted." *(field-level warning; Run stays enabled)*
- **Run length:** "Runs over 500 days are disabled in the online demo." *(demo only)*

## Field help (always visible, one line)

| Field | Help |
|---|---|
| Short SMA | Days in the fast average. A BUY signal fires when it crosses above the slow one. |
| Long SMA | Days in the slow average. No signals until this many prices exist. |
| Trade quantity | Shares per trade. Trade value = quantity × price. |
| Max trade size | RiskGuard rejects any single trade worth more than this. Applies to BUYs and SELLs. |
| Max concentration | RiskGuard rejects a BUY if the holding would exceed this share of the portfolio. |
| Days | Length of the simulated run. |
| Starting cash / price | Portfolio cash and the asset price on day 0. |
| Volatility | Daily price swing (standard deviation). 2% means a typical day moves about ±2%. |
| Drift | Average daily change. +0.05% a day compounds to about +13% over 252 simulated days. |
| Seed | The same seed and settings replay the same market. Leave empty for a new one. |
| Service URLs | Where AlphaBot and RiskGuard are running. *(under "Advanced")* |

## Field validation (inline, under the field)

- Must be a whole number of 1 or more.
- Must be between 1 and 500.
- Must be more than $0.
- Must be between 0% and 100%.
- Seed must be a whole number from 0 to 2,147,483,647.

## Day explanations (timeline row and trade detail)

| State | Copy |
|---|---|
| Warming up | Warming up · needs 30 days of prices for the long average (day 12 of 30). *(uses the actual Long SMA)* |
| No signal | No signal. Short SMA 98.12 stayed below long SMA 99.40. |
| Signal, already holding (BUY while long) | **Signal, already holding · no new trade.** SMAs crossed upward, but the strategy is already in a position. |
| Signal, nothing to sell (SELL while flat) | **Signal, nothing to sell · no trade.** SMAs crossed downward, but the strategy holds no shares. |
| Signal, not enough shares | **Signal, not enough shares · no trade.** SMAs crossed downward, but the trade quantity is more than the shares held. |
| Signal ignored (repeat) | **Signal ignored · repeat of day 51.** Same trade RiskGuard rejected on day 51. |
| Signal, position corrected | **Signal, position corrected · no trade.** AlphaBot thought it was long but no shares were held, so it reset to flat. |
| Bought | Bought 100 at $98.24. RiskGuard approved: all 3 rules passed. |
| Sold | Sold 100 at $94.19. RiskGuard approved: both rules passed. |
| Approved, not executed · not enough cash | BUY needed $10,050 at execution; cash was $9,800. |
| Approved, not executed · not enough shares | SELL of 100 at execution; 60 shares held. |
| Approved, not executed · proposal incomplete | AlphaBot's approved proposal had no price. Open the raw messages. |
| Approved, not executed · unknown action | Action 'HOLD' isn't BUY or SELL. |
| Error | Something went wrong on day 143: AlphaBot's reply was missing the decision. Open the raw messages for details. |

## Rejections, by rule

Header: **Rejected by RiskGuard · {Rule name}**

| Rule | Copy |
|---|---|
| Max trade size | This BUY was worth $10,469 (100 × $104.69). The cap is $10,000. Over by $469 (4.7%). |
| Max trade size (SELL that closes the position) | This SELL was worth $10,713 (100 × $107.13). The cap is $10,000. Over by $713 (7.1%). This SELL would have closed the position. The size cap applies to exits too, so the position stays open. |
| Max concentration | After this BUY, TECH would be 54.2% of the portfolio. The limit is 50.0%. Over by 4.2 points. |
| Enough cash | This BUY costs $10,469. Cash available: $9,312. Short by $1,157. |
| Enough shares | Tried to sell 100 shares. Holding 60. |
| Invalid proposal | RiskGuard rejected the proposal as invalid: {reason}. This usually means a bug, not a risk decision. |

"Not checked" line: "Not checked: Max trade size. RiskGuard stops at the first rule that fails."

## Outages

| Case | Badge | Copy |
|---|---|---|
| RiskGuard unavailable (one day) | ◇ No risk review | AlphaBot proposed BUY 100 at $104.69 but couldn't reach RiskGuard, so nothing was executed. This isn't a risk decision. |
| RiskGuard unavailable (run summary) | | 12 days had no risk review. Check that RiskGuard is running at http://127.0.0.1:8080, then run again with the same seed. |
| AlphaBot unavailable (one day) | ◇ No decision | AlphaBot didn't respond on day 143, so no decision was made. |
| RiskGuard timeout | ◇ No risk review | RiskGuard didn't answer within 10 seconds. Nothing was executed. |

## Empty, loading and zero states

- **Empty results:** "Run a simulation to see each decision AlphaBot and RiskGuard make, day by day."
- **Streaming, before day 1:** "Connecting to AlphaBot…"
- **Filter with no matches:** "No rejected trades in this run." / "No problems in this run."
- **Zero-trade chart overlay:** "No trades in this run." followed by the specific cause (see Completed, no trades) and a [Show the rejected signals] link.
- **Portfolio chart when flat:** "Portfolio stayed at $100,000. No trades were executed."

## Inspector

- Tabs: `Request to AlphaBot` · `Response from AlphaBot` · `Raw JSON`
- Copy button: "Copy JSON" → "Copied"
- Note: "RiskGuard's verdict is shown as AlphaBot reported it. The AlphaBot→RiskGuard messages aren't captured by the simulator."

## Disclaimer (footer and case study)

"Independent redesign of an open-source ADK/A2A sample. Simulation with synthetic data; not financial advice."

## Revision after hi-fi review (2026-12-01)

These rules override anything above that conflicts.

- **Glyphs are reserved for day states.** ▲ ▼ ✕ ○ ◇ ! appear only as day-state markers, badges and rows. Stat tiles use the sign alone: "−$1,183", never "−$1,183 ▼". The finding banner uses an info icon (i in a circle), which isn't a state glyph.
- **Amounts on timeline rows are labelled.** Cash flow: "cash +$8,949" / "cash −$9,546". Trade value on rejections: "value $10,713". Muted text.
- **Rule counts use one pattern.** "RiskGuard approved: 3 of 3 rules passed." (BUY) / "2 of 2 rules passed." (SELL). Rule names appear in the trade detail.
- **The headline finding** sits in the run status with an info treatment: "Finding: from day 124 the position stayed open. All 7 SELL signals were over the $10,000 cap."
- **Size cap** lives in the chart legend as "--- Size cap at $100.00", not on the plot.
- **The selected day** is highlighted on both charts: a ring on the marker plus a label ("Day 177 · Rejected", "Day 177 · $99,491").
- **The signal line labels every number.** "Day 176: SMA 5 108.14 ≥ SMA 30 107.67 → Day 177: SMA 5 107.65 < SMA 30 107.75 (crossed below)".
- **Rules in their own words.** Enough shares: "needs 100 shares · holds 100 · Passed". Enough cash: "needs $9,842 · has $100,000 · Passed · $90,158 to spare". Limit rules keep "limit · actual".
- **Portfolio table for a rejected trade:** Current | Change | *If executed (didn't happen)*. The third column is muted and italic. There is no footnote.
- **Synthetic ticker:** the trade-detail header says "TECH (synthetic)" once.
- **Zero-count filters** stay visible but disabled ("Problems 0").
- **Environment-aware infrastructure copy.** Locally, name the URL and the command ("Check RiskGuard at http://127.0.0.1:8080 (uv run python -m riskguard)"). In the online demo, never show internal addresses: "RiskGuard didn't respond from day 88. 9 proposals were never reviewed, so nothing was executed for them. Run again with the same seed." Failed to start (demo): "The demo agents didn't respond. Try again in a moment."
- **390px:** a Menu button opens About the demo, GitHub, and Theme (System / Light / Dark, remembered on this device).
