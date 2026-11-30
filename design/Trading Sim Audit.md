# Trading Sim Audit

Heuristic UX audit of the Agentic Trading Simulator, an open-source ADK/A2A sample (kweinmeister/agentic-trading, upstream `main` @ `54ce8c6`). This is an independent redesign; it is not affiliated with Google or the maintainer.

Simulation only, with synthetic prices. Every portfolio value and trade in this document is UI content from a random walk, not evidence of strategy performance.

- **Audited:** 2026-11-30, local run of all three services on macOS with Chrome.
- **Screenshots:** `screenshots/before/`.
- **Raw evidence:** `Audit Evidence/`.

## Severity scale

| Level | Meaning |
|---|---|
| 4 Critical | Misleads the user, or blocks the core question ("why did/didn't it trade?") |
| 3 High | Causes wrong conclusions or a dead end in a common flow |
| 2 Medium | Slows the user down, or excludes some users, with a workaround |
| 1 Low | Polish |

## Top 5 problems

### 1. You can't see why a trade happened or didn't (Critical)

The decision chain (signal → proposal → risk review → execution → portfolio effect) exists in the code but never reaches the screen as structure.

- **No reason on the chart.** Markers show only day, price and a trace name ("Rejected Buy"); there's no `hovertemplate`. To find a reason you scroll a monospace textarea and match day numbers by hand.
- **Silent days look identical.** In a default 100-day run, 96 days are "No trade proposed". The log text separates "still warming up" (28 days), "no crossover" (67) and "signal, but no action because of position state" (1), but none of these is visible on the chart.
- **The signal itself is hidden.** The crossover test (yesterday's vs today's short and long SMAs) appears only in AlphaBot's server log. A SELL signal while flat disappears as "no trade action needed based on current state or recent rejections", which merges two different reasons.
- **The risk reason has no structure.** It's buried in a sentence: "Trade Rejected (A2A): Exceeds max position size per trade ($10469.41 > $10000.00)". The rule, the limit and the actual value aren't separate data.
  - Approved trades never show how close they came to a limit.
  - Rule order matters (cash → concentration → size for BUY) but isn't visible, so a rejection never tells you which rules weren't evaluated.
- **The fuller log is never shown.** `detailed_log` is computed and passed to the template, but never rendered.

Evidence: `BeforeResults1440.png`, `BeforeChart.png`, `BeforeLog.png`, `BeforeResultsLog.txt`.

![Results today](screenshots/before/BeforeResults1440.png)

### 2. An agent outage looks like a risk decision (Critical)

With RiskGuard stopped, every proposal comes back as REJECTED, with the reason "A2A SDK Error: Network communication error… Is RiskGuard running?".

- The chart draws these as ordinary red "Rejected Buy" markers.
- The status banner says **"Simulation completed successfully."**
- Failing closed is the right *behaviour*: no trade executes without a review. The problem is the presentation. A user reading the chart concludes the risk rules blocked the trades, when no rule was evaluated at all.
- With AlphaBot stopped, the run fails with one raw string containing an exception chain and the agent-card URL. Nothing says which service is down or how to start it.

Evidence: `BeforeRiskGuardDown1440.png`, `BeforeAlphaBotDown1440.png`.

![RiskGuard down](screenshots/before/BeforeRiskGuardDown1440.png)

### 3. The defaults block trading, and setup doesn't warn you (High)

The defaults are 100 shares per trade, a $10,000 max trade size and a $100 starting price. With the positive default drift, the price is usually above $100 by the time the 30-day SMA warms up, so **every BUY above $100 is rejected**.

- **How often it happens.** 3 default runs gave 2 with a rejected BUY. In the screenshot capture loop, the first run with any rejection was the 11th. Sample sizes are small and the results vary a lot; this shows the mechanism, not a rate. The mechanism itself is certain: 100 × any price above $100 exceeds $10,000.
- **The captured run.** Price rose 100 → 130, and both BUY signals were rejected ($10,469 and $11,564 > $10,000).
  - The result was zero trades and a flat portfolio line.
  - Its axis read 99.999k–100.001k, and the shares axis ran −1 to 1.
  - Nothing on screen connects the flat chart to the rule.
- **Setup explains little.**
  - Parameters are explained only through `title` tooltips, which don't work for keyboard or touch users.
  - Units are unexplained: volatility "0.02" means a 2% daily standard deviation, and trend "0.0005" means +0.05% a day.
  - Nothing checks how parameters interact (quantity × price vs the cap).
  - Short SMA ≥ Long SMA (40 vs 10) is accepted and reported as a success (`BeforeShortAboveLong1440.png`).
- **Validation errors are raw Pydantic output**, e.g. "1 validation error for SimulationRunParams alphabot_trade_qty Input should be greater than 0 [type=greater_than…] For further information visit https://errors.pydantic.dev…". The message isn't attached to the field (`BeforeValidationError1440.png`).
- **Related logic issue (out of scope; upstream issue drafted).** The same size rule also rejects a SELL that would *close* the position (SELL 100 @ $101 → rejected), so the guard can keep the strategy in a trade. See `Upstream Issue Drafts.md`.

### 4. The charts don't carry meaning and fail contrast (High)

- **Approved vs rejected is colour-only** (lime vs red); the triangle shape encodes buy/sell. This fails WCAG 1.4.1, and lime vs red is hard to tell apart with red-green colour blindness.
- **Graphic contrast fails WCAG 1.4.11 (3:1)** against Plotly's default plot background `#E5ECF6`:

| Mark | Colour | Contrast |
|---|---|---|
| Approved marker (lime) | `#00FF00` | **1.15:1** |
| Cash line (lightgreen) | `#90EE90` | 1.19:1 |
| Price line (skyblue) | `#87CEEB` | 1.46:1 |
| Short SMA (orange) | `#FFA500` | 1.66:1 |
| Long SMA (lightcoral) | `#F08080` | 2.18:1 |
| Rejected marker (red) | `#FF0000` | 3.36:1 |

Method: WCAG relative-luminance formula, computed in Python from the hex values in `simulator/main.py`.

- **Axis formatting breaks on flat data**: "100.0005k", "99.9995k", and fractional or negative shares.
- **The portfolio panel mixes $ and share count** on two y-axes with no visual tie between line and axis.
- **The risk limits aren't drawn anywhere**, e.g. the price at which quantity × price hits the cap.
- **There's no text or table alternative.** The chart div has no role, no label and no data table. Screen-reader users get nothing from the results.
- **The legend** is a three-column block under the chart, with groups ordered "grouped+reversed".

Evidence: `BeforeChart.png`.

### 5. Loading, long runs and narrow windows leave you stranded (High)

- **Narrow windows lose the results.** There are no media queries. Below ~700px the results column computes to **0px wide**, positioned off-screen; at 390px it measured x=392, width=0 (`getBoundingClientRect` via Playwright). The results don't stack under the settings: they disappear (`BeforeNarrowResults390.png`).
- **Long runs block with no progress.** The run is one synchronous POST, and the only feedback is the button text changing to "Running...", with no progress and no cancel. Per-day cost grows with run length, so total time grows roughly with the square of the run length:

| Days | Time | Per day |
|---|---|---|
| 100 | 0.79 s | 7.9 ms |
| 200 | 2.32 s | 11.6 ms |
| 300 | 4.68 s | 15.6 ms |
| 400 | 8.32 s | 20.8 ms |
| 500 | 11.9 s | |

Method: `/usr/bin/time` around a curl POST, one sample each, all services local. The likely cause is ADK in-memory session events piling up per run (unverified). The slider caps the UI at 500 days, but the server accepts up to 10,000.

- **Each run is a full page reload.** Results replace the page, scroll position resets, and you can't compare runs or reproduce one (there's no seed).

## Full findings by area

| # | Area | Finding | Sev |
|---|---|---|---|
| F1 | Decision legibility | No per-trade reason on the chart; reasons only in the textarea | 4 |
| F2 | Decision legibility | Signal, SMAs and crossover test not exposed; "signal but no action" merged with "recent rejection" | 3 |
| F3 | Risk voice | Rule, limit and actual value only inside a sentence; no margin shown for approvals; rule order invisible | 3 |
| F4 | Risk voice | Rejections not filterable or countable; no "rejected only" view | 2 |
| F5 | Agent down | RiskGuard outage shown as rejections plus "completed successfully" | 4 |
| F6 | Agent down | AlphaBot outage: raw exception chain; doesn't name the service or the fix | 3 |
| F7 | Setup | Defaults reject BUYs above $100; no pre-run warning | 3 |
| F8 | Setup | Help is `title`-only; units unexplained (volatility, drift, concentration %) | 2 |
| F9 | Setup | Short ≥ Long SMA accepted; raw Pydantic errors not tied to fields | 3 |
| F10 | Setup | Service URLs mixed in with strategy settings; no presets | 1 |
| F11 | Charts | Colour-only status; marker and line contrast 1.15–2.18:1 | 3 |
| F12 | Charts | Broken axis formatting on flat data; no zero-trade empty state | 3 |
| F13 | Charts | Risk limits not drawn; no data-table alternative | 2 |
| F14 | States | No progress or cancel; run time grows roughly quadratically | 3 |
| F15 | States | Empty state is one sentence; no hint of what a run will show | 1 |
| F16 | Layout | Results 0px wide below ~700px | 3 |
| F17 | Raw data | A2A messages, task IDs and the AlphaBot↔RiskGuard exchange not viewable | 2 |
| F18 | Reproducibility | No seed; runs can't be repeated or compared | 2 |
| F19 | Trust | Disclaimer present (good), but nothing on the results marks values as simulated | 2 |
| F20 | Performance | Plotly full bundle (1.38 MB transfer, 4.5 MB raw) loads render-blocking on the setup page, where there's no chart | 2 |
| F21 | Dev experience | `deploy_local.sh` calls bare `python` and backgrounds without `wait`/`trap`, so Ctrl+C doesn't stop services. This matches upstream issue #1, "can't completely shut down". | 1 |

## Accessibility results

Method:
- **axe-core 4.14.1**, injected with Playwright 1.65 into installed Chrome at 1440×900. Tags: wcag2a, wcag2aa, wcag21a, wcag21aa, best-practice. Run on the empty page and on a results page.
- **Lighthouse 12.8.2** CLI on `/` (the setup page; results come from a POST so Lighthouse can't load them directly). Desktop and mobile presets, simulated throttling, headless Chrome.
- **Keyboard:** 20 Tab presses, recording `document.activeElement` and its computed outline at each stop.
- **Chart contrast:** computed by hand (axe doesn't inspect SVG chart marks).

**axe violations (results page)**

| Impact | Rule | Nodes | Detail |
|---|---|---|---|
| Critical | `label` | 1 | Log textarea has no label |
| Serious | `color-contrast` | 4 | Run button white on `#3498db` = 3.15:1; `.info-note` grey; footer links |
| Serious | `link-in-text-block` | 2 | Footer links 1.82:1 vs surrounding text, no underline |
| Moderate | `landmark-one-main` | 1 | No `<main>` |
| Moderate | `heading-order` | 1 | Metric cards jump h2 → h4 |
| Moderate | `region` | 37 | Content outside landmarks |

The empty page has the same set, minus `label` and `heading-order`.

**Lighthouse (setup page)**

| Preset | Accessibility | Performance | Best practices | FCP / LCP |
|---|---|---|---|---|
| Desktop | 84 | 64 | 96 | 3.3 s / 3.3 s |
| Mobile | 84 | 56 | 96 | 9.7 s / 9.7 s |

Performance is dominated by the render-blocking Plotly script (estimated savings 3.1 s desktop, 9.1 s mobile). Best practices loses points only for a missing favicon (404).

**Keyboard and screen reader**
- **Tab order** follows the form top to bottom, then the footer links. The browser's default focus ring is visible on every stop (pass).
- **The chart can't be reached by keyboard** and has no text alternative.
- **Results arrive by full reload** with no focus management and no live region. A screen-reader user isn't told the run finished or failed.
- **Emoji in headings and the button** are read aloud ("rocket Run Simulation").
- **Slider values** are in `<output>` elements that aren't tied to their inputs; units aren't announced.

Evidence: `screenshots/before/BeforeKeyboardFocus.png`, `Audit Evidence/`.

## Upstream signal

- The upstream repo has one issue ever, #1 "can't completely shut down" (closed). It's about stopping the backgrounded services; see F21.
- Discussions are off. Every merged PR is by the maintainer or Dependabot.
- So there are **no real user reports about the UI to cite**. The problems above come from heuristic review, measurement and code reading, not user research. The case study will say so.
- It also means an upstream PR's chances are unknown: the maintainer hasn't merged outside contributions so far.

## Reference patterns

Public docs only; no accounts were used. These are patterns to borrow, not screens to copy.

| Product | Pattern | Applies to |
|---|---|---|
| TradingView Strategy Tester ([report values](https://www.tradingview.com/support/folders/43000587044-i-d-like-to-know-more-about-values-in-the-strategy-tester-report/)) | "List of Trades" table with a **Signal** column per trade, tied to chart markers; Long/Short split; export | Decision timeline as a table linked to chart markers; a signal column |
| QuantConnect backtest results ([docs](https://www.quantconnect.com/docs/v2/cloud-platform/backtesting/results)) | Separate **Orders** and **Logs** tabs; open an asset plot from an order row; CSV download | Separate structured decisions from raw logs; jump from a row to the chart |
| Langfuse traces ([data model](https://langfuse.com/docs/observability/data-model), [log-level filter](https://langfuse.com/changelog/2025-02-10-trace-log-level-filter)) | Trace = tree of nested observations, each with **input/output**; **log level** (DEFAULT/WARNING/ERROR) filter; tree/timeline toggle | Message inspector per step (Simulator→AlphaBot→RiskGuard as nested spans); an "errors" filter that separates outages from rejections |
| IBKR order preview / Check Margin ([KB](https://ibkb.interactivebrokers.com/node/644)) | Before sending: **Current / Change / Post-trade** columns, plus warnings | Trade detail before/after portfolio; a pre-run "what if" check for setup |

## Proposed scope

In scope (decided at the Phase 0 checkpoint):
- **Decision timeline.** Streamed over SSE with day X of N and cancel. Filterable: all, trades, rejected, unavailable, signals.
- **Trade detail.** Signal and SMAs → proposal → rule, limit and actual (and the rules not evaluated) → execution → Current / Change / Post-trade portfolio.
- **Distinct "agent unavailable" state.** Own colour, icon and label, plus a non-success run status ("Completed with errors: N steps had no risk review"). Needs a minimal, tested simulator change.
- **Optional fields** on RiskGuard (`rule`, `limit`, `actual`) and AlphaBot (`signal`, `short_sma`, `long_sma`). Strategy and risk logic unchanged. Kept as separate commits.
- **Optional seed.** Changes only the price generator; shown on every results page.
- **Setup.**
  - grouped parameters with visible help and units;
  - presets;
  - field-level validation, and a Short ≥ Long warning;
  - a pre-run check for quantity × price vs the cap, with one-click fixes;
  - the same explanation on a zero-trade result.
- **Charts.**
  - accessible palette (≥3:1 marks);
  - status that uses shape and label as well as colour;
  - clean axis formats;
  - risk-limit overlay;
  - hover reasons;
  - a data table per chart.
- **Raw A2A inspector** per step, with a JSON toggle.
- **Layout and accessibility.**
  - stacks down to 390px;
  - `<main>` and landmarks;
  - labelled log;
  - AA contrast;
  - live region for run status;
  - Plotly loaded only when needed.

Unchanged: the SMA strategy, the RiskGuard rules and their order, the A2A protocol usage, `POST /run_simulation`.

Out of scope:
- Fixing the SELL-blocked-by-size-rule logic (upstream issue drafted instead).
- Changing defaults upstream (we explain the defaults rather than silently changing them).
- Live data, accounts and real orders (never).
- Run comparison stays a stretch goal.
