# Case Study Notes

Running notes for /work/agentic-trading. Each entry: the decision, the options, why, and the evidence. These are facts only; the polishing happens in Phase 6.

Framing: independent redesign of an open-source ADK/A2A sample. Simulation with synthetic data; not financial advice. No returns or P&L claims. No user research yet: findings come from heuristic review, measurement and code reading, until the Phase 4 usability sessions (notes from Moncef only).

---

## 2026-11-30 · The problem, in one run
- **What:** default settings, a price rising 100 → 130, zero trades. Both BUY signals were rejected by the $10,000 trade size cap (100 × $104.69, 100 × $115.64). The portfolio chart is a flat line with axes reading "99.9995k" and "−0.5 shares", and nothing on screen connects the two.
- **Evidence:** `screenshots/before/BeforeResults1440.png`, `BeforeResultsLog.txt`, audit problem #3.
- **Use:** the opening "before" image.

## 2026-11-30 · An outage looked like a risk decision
- **What:** with RiskGuard stopped, the run said "Simulation completed successfully" and drew the outages as red "Rejected" markers.
- **Decision:** a distinct state (◇ "No risk review"), its own colour and label, and the run status "Completed with errors".
- **Why:** principle 3, a failure is never a decision. Failing closed is right; *presenting* it as a rule decision is what misleads.
- **Evidence:** `BeforeRiskGuardDown1440.png`.

## 2026-11-30 · Front end: stay in FastAPI
- **Options:** (a) Jinja + Plotly + one plain-JS module, no build step; (b) a separate SPA.
- **Chose (a).** It stays a drop-in for the sample, has no toolchain, and `POST /run_simulation` keeps working.

## 2026-11-30 · Decision data: optional fields, not string parsing
- **Options:** (A) parse rule names out of reason strings; (B) additive optional fields (`rule`/`limit`/`actual`, `signal`/`short_sma`/`long_sma`).
- **Chose (B):** explicit, tested, backward-compatible, with strategy and risk logic unchanged.

## 2026-12-01 · Seed for reproducibility
- **Decision:** optional seed, price generator only, shown on every result. Unseeded behaviour is unchanged for existing tests. Commit `7f2ea8d`.
- **Why:** J5 ("tune one rule, see its effect") is impossible without replaying the same market.
- **Side effect worth telling:** seed 1234 over 1,000 days reproduces the blocked-SELL bug in the full app (day 177).

## 2026-12-01 · Performance: root cause, not a spinner
- **Hypothesis tested and rejected:** "the full price history is re-sent each step". The history is a fixed window of `long_sma + 20`.
- **Actual cause:** ADK's `InMemorySessionService.get_session` deep-copies the whole session twice a day, and the session grows every day. That accounted for 12.75 s of AlphaBot's 14.2 s in a 400-day profile.
- **Fix:** load at most 20 recent session events, since AlphaBot reads only session state. Commit `513e417`.
- **Proof:**
  - an equivalence test: full history vs window, 300 seeded days, identical outcomes and trades;
  - byte-identical decision logs end to end at 100, 500 and 1,000 days.
- **Result:**

| Days | Before | After |
|---|---|---|
| 100 | 0.73 s | 0.46 s |
| 500 | 12.75 s | 2.24 s |
| 1,000 | 55.67 s | 4.62 s (12×) |

  Method: medians of 3, local, M4 Pro. Details in `Audit Evidence/Performance Benchmark.md`.

## 2026-12-01 · Decision state model as the shared vocabulary
- **What:** 10 day states and 8 run states, each with a glyph, colour token, trigger and copy. They drive the timeline, filters, markers and tests.
- **Why:** the old UI had three: approved, rejected, and an undifferentiated "no trade" for 96% of days.
- **Evidence:** `Decision State Model.md`.

## 2026-12-01 · Demo architecture on Vercel
- **Finding:** AlphaBot's per-run state lives in process memory across ~hundreds of requests. Splitting it into serverless services would silently change decisions.
- **Proposal:** one function, with the agents mounted in-process and the A2A messages unchanged. Locally it's still three services. See `Vercel Demo Plan.md`. Pending approval.

## 2026-12-01 · Results layout: two options (low-fi)
- **A, timeline beside the chart:** row ↔ marker sync; trade detail swaps into the same panel; tabs at 390px.
- **B, timeline as a full-width table below the chart:** TradingView-style; detail opens as a drawer.
- **Recommendation: A.** The core job is "why did or didn't it trade". A keeps the reason next to the price action. B's strengths (wide table, CSV) become "View as table" / "Export" inside A.
- **Shared in both:** setup with the pre-run check above Run; the trade detail panel (Signal → Proposal → Risk review with rule rows → Execution → Current / Change / Post-trade).
- **Evidence:** Figma file "Agentic Trading Redesign", page "Wireframes (low-fi)". Exports in `screenshots/wireframes/`.
- **Pending:** Moncef's pick.

## 2026-12-01 · Decisions locked after the wireframes
- **Layout A:** the timeline sits beside the chart, synced both ways. B's table and CSV export live inside A.
- **Outages:** an explicit `review: "unavailable"` field, never error-text matching (brittle if upstream wording changes).
- **Demo:** one function, copy agreed: "The online demo runs all three agents in one process; A2A messages are unchanged, only the network hop is replaced." Hobby plan only.
- **Keep for the story:** my first performance hypothesis (re-sent price history) was wrong. Profiling showed the ADK session deep-copy. Show the wrong guess, then the evidence.
- **Repo:** moved to github.com/moncefabad/agentic-trading-redesign so it's credited to Moncef Abad.

## 2026-12-01 · Hi-fi built on real runs, not mock data
- **Decision:** every chart and timeline row in Figma comes from an actual seeded run (seeds 1234 and 10), generated in-process with the real AlphaBot and RiskGuard logic. The designs show what the simulator really does.
- **What the real data showed:**
  - Seed 1234: from day 124 the strategy is stuck long; all 7 SELL signals are rejected by the size cap. That's the exit-blocking issue, visible in the UI.
  - Seed 10: zero trades. The price never fell to $100.00, so no BUY fit the $10,000 cap.
- **Outage scenario:** RiskGuard failing from day 88 gives 9 days with no risk review. The old UI would have drawn them as 9 red "Rejected". The new UI shows ◇ "RiskGuard unavailable", "Rejected by RiskGuard: 0", and "Completed with errors".
- **Contrast:** 54 token pairs, all AA in both modes; one token darkened during the check. Method and script in `Tokens And Contrast.md`.
- **Tabular figures:** Figma's API can't switch on `tnum`, so figures use IBM Plex Mono (monospaced). The same choice carries into code.
- **Evidence:** `screenshots/hifi/`, Figma pages Foundations, Components, Screens 1440, Screens 390, Prototype.

## 2026-12-01 · Build: the tests found real bugs
- **What:** the Playwright flow test (the same path as the Figma prototype) found three bugs that manual clicking had missed:
  - the Cancel button stopped working mid-run, because the status bar re-rendered on every streamed day and replaced the button;
  - clicking a ✕ marker sometimes opened nothing, because the price line's point at the same spot caught the click;
  - keyboard focus was lost when the timeline re-rendered.
- **Use:** "test the prototype path, not just the functions".

## 2026-12-01 · Same decisions, new interface
- **Proof:** seed 1234 at 100, 500 and 1,000 days through the three real services gives byte-identical decision logs before and after the whole redesign. The new fields are additive and the reason strings are unchanged.

## 2026-12-01 · Outages are testable on purpose
- **What:** the demo can simulate RiskGuard going down from a chosen day. The A2A call fails exactly as a real outage would, at the transport level.
- **Why:** you can't design or usability-test an error state you can't reproduce. Seed 1234 with an outage from day 88 gives the same 9 affected days every time.
- **Result on screen:** "Completed with errors · 9 days had no risk review", "Rejected by RiskGuard: 0", and the note "These markers are not rejections."

## 2026-12-01 · The seed 2 story for the prototype flow
- **What:** default settings, then the pre-run fix (quantity 66: "66 × $151.50 = $9,999"). With seed 2 the price climbs past $151.51 once: day 281, a BUY at $151.99, actual $10,032, over the cap by $32.
- **Why it's a good demo:** the fix is honest. It makes room for a 50% rise, not a guarantee, and the one rejection shows the rule working, with its exact numbers.

## 2026-12-01 · Accessibility and performance, measured the same way twice
- axe-core: before, 1 critical and 2 serious rule failures on the results page; after, 0 of any impact on 8 checks (4 screens × light/dark).
- Lighthouse, setup page, same tool version and throttling: desktop 64 → 100 performance, 84 → 100 accessibility; mobile 56 → 95 and 84 → 100.
- **Caveats to keep in the story:** Lighthouse measures only the setup page (results need a run). Local responses weren't gzip-compressed. Plotly is deferred until results render, which is why setup is fast.

## 2026-12-01 · Bug reported upstream
- **Issue:** https://github.com/kweinmeister/agentic-trading/issues/175, "Max position size rule rejects SELLs that close an existing position".
- **Posted:** 2026-12-01, with Moncef's OK, text exactly as approved.
- **Status:** fixed upstream. Closed as completed 2026-12-13 by upstream PR #181 ("do not block risk-reducing SELLs with max_pos_size"). The demo keeps the original rule on purpose, so seed 1234 still reproduces it.
- **Case study wording:** "reported the issue to the ADK sample's maintainer, who fixed it" (do not claim the fix; the maintainer wrote it).

## 2026-12-01 · Live, and measured in production
- **Live demo:** https://agentic-trading-redesign.vercel.app. Every check passes (`Audit Evidence/Production Verification.md`).
- **Lighthouse on production, setup page:** desktop 100 / 100 / 100; mobile 100 / 100 / 100. First version (local): desktop 64 / 84 / 96, mobile 56 / 84 / 96. Same tool version and settings.
- **Positioning for public material:** a personal project, "a trading console where every agent decision explains itself". Don't use "redesign", "fork", "original repo", "improved", "existing UI" or the original author's name in the case study body, CV, LinkedIn or interview story. One credits line, small, at the bottom of the case study and on the demo's About page: "Agents and simulator based on an open-source Google ADK/A2A sample (Apache-2.0). Simulation with synthetic data; not financial advice."
- **What Moncef did, in his words:** designed and built the console, added the decision data layer, found and fixed the performance bottleneck. The agents' trading logic, the risk rules, the simulator engine and A2A are not his: "the agents run a moving-average strategy and a rule-based risk check".

## 2026-12-01 · Published
- **Case study:** https://moncef.co/work/agentic-trading. Usability section is a marked placeholder until Moncef sends his 3 session notes; use only what's in them.
- **Figma prototype:** not linked; needs Moncef's OK to make it public.

## 2026-12-01 · Renamed to agentic-trading-console
- Repo: https://github.com/moncefabad/agentic-trading-console (GitHub 301-redirects the old name, so issue #175's link keeps working).
- Live demo: https://agentic-trading-console.vercel.app. The old https://agentic-trading-redesign.vercel.app 308-redirects, paths and query strings included.

## Update 2026-12-21
- Production Lighthouse (measured 2026-12-21): 100 / 100 / 100 / 100 on desktop and mobile. Layout shift 0.017 on mobile after rendering the default warning on the server (it was 0.20 before).
- Positioning: "agent observability for trading simulations", "rule-based agents". The case study images and recording were rebuilt from the new UI.
