# Define

Independent redesign of an open-source ADK/A2A sample. Simulation only, with synthetic data.

## Users

**1. The ADK/A2A developer.** They cloned the sample to learn how two agents talk over A2A.
- They know Python and HTTP, not necessarily trading.
- They want to see the protocol working: what message went where, what came back, and what happens when a service is down.
- Today they read server logs in three terminals.

**2. The trader evaluating an agent strategy.** They want to know whether the agent and its risk guard behave the way they'd expect.
- They know SMAs, position sizing and exposure limits.
- They want to see each decision, why it happened, and what the guard blocked and by how much.
- They know a random-walk backtest proves nothing about returns. They're judging *behaviour*, not P&L.

## Jobs to be done

| # | When… | I want to… | So I can… | User |
|---|---|---|---|---|
| J1 | setting up a run | understand each parameter and see conflicts before I run | avoid wasting a run on settings that can't trade | both |
| J2 | a run finishes | see every day's decision in order, including days with no trade | trust that nothing happened off-screen | both |
| J3 | RiskGuard blocks a trade | see the rule, the limit, the actual value and the gap | tell if the guard is doing its job or misconfigured | trader |
| J4 | something goes wrong | tell an agent outage apart from a risk decision immediately | fix the right thing | developer |
| J5 | tuning a risk limit | rerun the same market with one setting changed | see the effect of that one change | trader |
| J6 | debugging the agents | open the exact A2A request and response for any step | check the contract without reading logs | developer |

J5 depends on the seed, which is done (commit `8c59631`). A side-by-side comparison view stays a stretch goal; rerunning with the same seed is in scope.

## Principles

1. **Every day is explainable.** No silent days.
   - This means every day in the timeline has a state and a one-line reason, including "warming up" and "no signal". A zero-trade run explains itself instead of showing a flat line.
2. **The risk guard speaks in numbers.** "Rejected" is never enough on its own.
   - This means a rejection always shows the rule, limit, actual value and gap ("$10,469 vs $10,000 cap, over by $469"). The trade detail lists which rules were checked and which weren't reached.
3. **A failure is never a decision.** An outage has its own state, shape, colour, label and run status.
   - This means a RiskGuard outage is drawn as ◇ "No risk review", never as ✕ "Rejected". A run with outages ends "Completed with errors", never "Completed successfully".
4. **Raw data is one click away.** The friendly view never hides the real one.
   - This means every timeline row opens the exact A2A request and response for that step, with a JSON toggle and copy.
5. **It's a simulation, and it looks like one.** Calm, dense, trader-grade.
   - This means a persistent "Simulated · synthetic data · seed 1234" label on every results view. Gains and losses are shown with sign and arrow, not green/red alone. There's no "profit" headline and no celebratory styling. Charts get tabular figures, sane axes and a data table.

## Scope

**Changes:**
- setup (groups, help, presets, validation, pre-run check);
- streaming decision timeline with progress and cancel;
- trade detail;
- risk rules panel;
- A2A message inspector;
- charts (palette, shapes, axes, limits, tables);
- states (empty, streaming, cancelled, completed with errors, failed);
- layout down to 390px;
- accessibility fixes;
- loading Plotly only when needed;
- the AlphaBot session-window performance fix (done, `30afa18`).

**Additive data:**
- optional `rule`, `limit` and `actual` on RiskGuard results;
- optional `signal`, `short_sma` and `long_sma` on AlphaBot outcomes;
- a distinct "risk review unavailable" signal (see `Decision State Model.md`, open decision D1).

**Stays the same:**
- the SMA crossover strategy, the RiskGuard rules and their order;
- the A2A message flow and default settings;
- `POST /run_simulation`.

**Out of scope:**
- fixing the SELL-blocked-by-size-rule logic (drafted as an upstream issue);
- real data, accounts or orders;
- run comparison (stretch).
