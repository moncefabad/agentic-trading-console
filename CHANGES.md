# Changes in this fork

This repository is an independent redesign by Moncef Abad of [kweinmeister/agentic-trading](https://github.com/kweinmeister/agentic-trading), licensed under the Apache License 2.0 (see [LICENSE](LICENSE)). It is not affiliated with Google or the original author.

As Apache-2.0 §4(b) requires, this file lists the files changed by Moncef Abad (2026). Modified and added source files also carry a short "Modified by" or "Added by Moncef Abad, 2026" header.

The agents' trading decisions are unchanged: seed 1234 at 100, 500 and 1,000 days gives byte-identical decision logs before and after these changes (method in `design/Progress Log.md`).

## Modified files

| File | Change |
|---|---|
| `README.md` | Project description and live demo at the top; "Credits and licence" section at the bottom |
| `.gitignore` | Ignores `.vercel` |
| `pyproject.toml`, `uv.lock` | Dev dependency `playwright`; pytest marker `e2e` |
| `common/models.py` | Optional fields on `RiskCheckResult` (`rule`, `limit`, `actual`, `review`) and `TradeOutcome` (`signal`, `short_sma`, `long_sma`, `rule`, `limit`, `actual`, `review`) |
| `common/config.py` | `DEFAULT_ALPHABOT_SESSION_EVENT_WINDOW` |
| `riskguard/rules.py` | Each rejection also returns the rule id, limit and actual value. Reason strings unchanged |
| `riskguard/agent.py` | Returns the result without empty fields |
| `riskguard/__main__.py`, `alphabot/__main__.py` | `build_app()` factored out of `main()` so the app can run in process |
| `alphabot/a2a_risk_tool.py` | Marks the review `completed`, `unavailable` (RiskGuard didn't answer) or `error` (bad reply) |
| `alphabot/agent.py` | Attaches the signal, both SMAs and the risk result to its events as `custom_metadata` |
| `alphabot/agent_executor.py` | Bounded window of ADK session events per step (performance only); copies decision details into the `TradeOutcome` |
| `simulator/market.py` | Optional `seed`; a seeded run uses a private `random.Random` |
| `simulator/main.py` | New UI at `/` and the JSON/SSE API; original page moved to `/classic`. `POST /run_simulation` unchanged apart from the optional seed |
| `simulator/templates/index.html`, `simulator/static/style.css` | Seed field and seed note on the original page |
| `tests/alphabot/test_a2a_risk_tool.py`, `test_agent.py`, `test_agent_executor.py` | Review status, decision metadata and passthrough tests |
| `tests/riskguard/test_rules.py`, `test_agent.py` | Rule, limit and actual tests |
| `tests/simulator/test_market.py`, `test_main.py` | Seed tests |
| `tests/integration/test_compliance_integration.py` | AlphaBot runner mocks accept `run_config` |

## Added files

| File | Purpose |
|---|---|
| `CHANGES.md` | This list |
| `simulator/engine.py` | Runs a simulation day by day and classifies each day into one of 10 decision states |
| `simulator/wording.py` | Labels and plain-language explanations for each state and run outcome |
| `simulator/api.py` | `GET /api/config`, `POST /api/run`, `GET /api/stream` (SSE); field validation; demo day cap and rate limit |
| `simulator/inprocess.py` | Hosts AlphaBot and RiskGuard in one process for the online demo. A2A messages are unchanged; only the network hop is replaced |
| `simulator/templates/app.html` | The redesigned page |
| `simulator/static/css/tokens.css`, `fonts.css`, `app.css` | Design tokens (light and dark), font faces, layout and components |
| `simulator/static/js/app.js`, `charts.js`, `axes.js`, `states.js`, `prerun.js`, `format.js` | Front end (plain ES modules, no build step). Plotly loads only when results render |
| `simulator/static/fonts/inter/`, `simulator/static/fonts/ibm-plex-mono/` | Inter and IBM Plex Mono, WOFF2, only the weights used. SIL Open Font License 1.1, see the `OFL.txt` in each folder |
| `index.py`, `vercel.json`, `.vercelignore` | One-function Vercel demo (`DEMO_MODE=1`, 500-day cap, per-IP rate limit) |
| `scripts/usability_session.sh` | Starts old and new UIs plus the outage demo for a usability session |
| `.github/workflows/redesign-tests.yml` | ruff, ty, pytest, JS unit tests and Playwright e2e on `redesign` and `design/**` |
| `tests/alphabot/test_session_window_equivalence.py` | Proves the session window doesn't change decisions |
| `tests/simulator/test_engine.py`, `test_api.py` | Engine states, reproducibility, outages, API and rate limit |
| `tests/js/prerun.test.mjs`, `tests/js/axes.test.mjs` | Validation, pre-run maths and axis ticks (`node --test`) |
| `tests/e2e/` | Browser tests: prototype flow, keyboard, outage, cancel, validation, narrow layout and theme |
| `design/` | Audit, design notes, screenshots, recording, evidence and the screen reader checklist |

## Visual pass (2026-12)

Modified in this pass: `simulator/templates/app.html` (outcome, agents, bottom navigation, settings as a section), `simulator/static/css/tokens.css`, `app.css` (rewritten), `simulator/static/js/app.js` (outcome and agent rendering, trace-style detail with collapsed technical details, bottom navigation and full-screen sheet), `charts.js` (resize after tab switch), `design/Audit Evidence/contrast_check.py` (reads `tokens.css`), `tests/e2e/test_flow.py`, `.github/workflows/redesign-tests.yml`.

Added: `simulator/static/js/agents.js` (agent counts, flow, outcome hero, sparkline), `simulator/static/js/icons.js`, `tests/js/agents.test.mjs`, `design/screenshots/visual-pass/`, `design/Audit Evidence/Visual Pass QA.json`.

Logo pass (2026-12-18): added `simulator/static/img/` (logo, favicons, touch and app icons, share image, supplied by Moncef Abad or derived from his mark); modified `simulator/templates/app.html` (inline mark, icon and share tags), `README.md` (logo header), `simulator/static/css/app.css` (brand mark, container-query agent flow, width cap), `simulator/static/js/app.js` and `icons.js` (compact sheet buttons, unused mark removed).

Lockup (2026-12-18): added `simulator/static/img/logo-full-dark.svg`, `logo-full-white.svg` (supplied by Moncef Abad) and `simulator/templates/_logo_full.html`; modified `simulator/templates/app.html`, `simulator/static/css/app.css`, `README.md`, `simulator/static/img/og-image.png`, `tests/e2e/test_flow.py`.

Art direction pass (2026-12-18): modified `simulator/static/css/tokens.css`, `app.css`, `simulator/static/js/agents.js` (agent involvement, clickable counts, hero facts, sparkline legend), `app.js`, `charts.js` (marker dimming, hover hooks), `states.js` (record filters, hourglass), `prerun.js` (wording), `tests/js/prerun.test.mjs`, `tests/e2e/test_flow.py`, `.github/workflows/redesign-tests.yml`; added `tests/js/states.test.mjs`.

Performance pass (2026-12-21): added `simulator/prerun.py` (server-side copy of the default pre-run check) and `tests/simulator/test_prerun_parity.py`; modified `simulator/main.py` and `simulator/templates/app.html` to render that warning in the HTML.
