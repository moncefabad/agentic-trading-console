# Production Verification

Live URL: https://agentic-trading-console.vercel.app (Vercel, MandM team, Hobby). Checks below ran on 2026-12-01 at the earlier name, https://agentic-trading-redesign.vercel.app, which now 308-redirects to the new domain. Deployed 2026-12-01 from commit `b204074` (deployment `cs3me6ezt`). It replaced the earlier production deployment that only returned 404s.

Method: Playwright with Chrome against the live URL (`Audit Evidence/capture/verify_prod.js`), plus curl for the status codes. Runs were spaced to stay inside the demo's rate limit (3 runs a minute, 20 an hour per IP).

| Check | Result | Evidence |
|---|---|---|
| / loads | Pass | Agentic Trading Simulator · every agent decision explained |
| Full 500-day run with streaming | Pass | streamed "Running · day N of 500", finished in 7.7 s: Completed · 500 days · 9 trades, 7 rejected by RiskGuardFind |
| Trade detail | Pass | Day 177 · SELL 100 TECH (synthetic) @ $107.13 |
| A2A and Raw JSON tabs | Pass | 2 A2A blocks; raw record for day 177 |
| Table view and CSV export | Pass | 25 rows per page; simulated-run-seed-1234.csv has 501 lines (header + 500 days) |
| About | Pass | leads with why; credits line at the bottom |
| GitHub link | Pass | https://github.com/moncefabad/agentic-trading-redesign → 200 |
| No page errors (light run) | Pass |  |
| Outage demo, no internal addresses | Pass | Completed with errors · 9 days had no risk reviewRiskGuard didn't respond from day 97. 9 proposals were never  |
| Dark mode | Pass | body rgb(9, 11, 15); zero-trade run |
| 429 at the rate limit | Pass | 4th run in a minute → 429 {"state":"rate_limited","title":"Too many runs in a short time.","detail":"The online demo |
| 600-day message | Pass | Error: Runs are limited to 500 days in the online demo. |
| 390px layout | Pass | scrollWidth 390; chart → stats → summary; tab "Decisions 500" |
| 404 for an unknown path | Pass | `/no-such-page` → 404 |
| Previews still protected | Pass | preview and per-deployment URLs → 302 to Vercel login; the production domain is public |

## Lighthouse on the setup page

Lighthouse 12.8.2, default simulated throttling, same settings as the local runs. Single runs; scores vary a little between runs.

| | Performance | Accessibility | Best practices |
|---|---|---|---|
| Desktop, first version (local) | 64 | 84 | 96 |
| Desktop, local | 100 | 100 | 100 |
| Desktop, production | 100 | 100 | 100 |
| Mobile, first version (local) | 56 | 84 | 96 |
| Mobile, local | 95 | 100 | 100 |
| Mobile, production | 100 | 100 | 100 |

Production mobile is higher than local mostly because Vercel compresses and caches the static files; the local server doesn't compress. Production metrics: desktop FCP 0.3 s, LCP 0.3 s; mobile FCP 0.9 s, LCP 1.2 s; TBT 0 ms on both.
