# Progress Log

Independent redesign of an open-source ADK/A2A sample (kweinmeister/agentic-trading). Simulation only, synthetic data.

## 2026-11-30 — Phase 0: set up and understand

**Setup**
- Cloned upstream `main` @ `54ce8c6` to `~/agentic-trading-redesign`. No GitHub fork yet (needs approval).
- `uv sync` OK (Python 3.12). `uv run pytest`: **149 passed**, 1 deprecation warning (anyio/pytest).
- Ran all three services with `uv run` (`deploy_local.sh` calls bare `python`, so it only works inside an activated venv).
- **No LLM is used.** AlphaBot and RiskGuard subclass ADK `BaseAgent` with deterministic Python logic; `google.genai.types` is imported only for message data structures. No Gemini key needed.

**Screenshots** (`design/screenshots/before/`). Captured with Playwright 1.65 driving installed Chrome, deviceScaleFactor 2. Script kept outside the repo.
- Empty: `BeforeEmpty1440`, `BeforeEmpty1280`
- Loading (400-day run): `BeforeLoading1440`
- Results with rejections: `BeforeResults1440`, `BeforeResultsViewport1440`, `BeforeChart`, `BeforeLog` (+ `BeforeResultsLog.txt`)
- Server validation error: `BeforeValidationError1440`
- Short SMA > Long SMA (accepted silently): `BeforeShortAboveLong1440`
- RiskGuard stopped: `BeforeRiskGuardDown1440`
- AlphaBot stopped: `BeforeAlphaBotDown1440`
- Narrow: `BeforeNarrowEmpty390/768`, `BeforeNarrowResults390/768`

**Observations to carry into the audit (method noted)**
1. Defaults collide: qty 100 × price above $100 > $10,000 max trade size, so every BUY above $100 is rejected. 3 default runs: 2 of 3 had a rejected BUY. The captured run: price 100 → 130, both BUY signals rejected, zero trades.
2. The max-size rule also rejects a SELL that would close the position. Checked by calling `check_trade_risk_logic` directly: SELL 100 @ $101 with 100 shares held → rejected. The guard can trap the strategy in a position. This is risk logic, so it's out of scope to change; it's a candidate for an upstream issue.
3. RiskGuard offline → status says "Simulation completed successfully" and the outage is drawn as ordinary red "Rejected" markers. (Failing closed is correct; presenting it as a risk decision is not.)
4. AlphaBot offline → a single raw error string with an exception chain.
5. Validation errors are raw Pydantic dumps. Short SMA ≥ Long SMA is not validated.
6. Below ~700px the results column is 0px wide and off-screen (no media queries). Measured with getBoundingClientRect at 390px.
7. Run time: 100 days 0.7s, 500 days 11.9s (`/usr/bin/time` on curl POST, 1 sample each). Growth looks superlinear. Only feedback is the button text changing to "Running...".
8. `detailed_log` is computed and returned to the template but never rendered.
9. No random seed, so runs can't be reproduced or compared.

## Next
- Waiting for your OK on the front-end approach and data-exposure option (see the Phase 0 report).

## 2026-11-30 — Phase 0 decisions (from Moncef)
- Front end: FastAPI + Jinja + Plotly + one plain-JS module, no build step. Add an SSE streaming endpoint; `POST /run_simulation` stays unchanged.
- Data: option B, optional fields only (RiskGuard `rule`/`limit`/`actual`; AlphaBot `signal`/`short_sma`/`long_sma`). Separate clean commits.
- Seed: approved. Optional, price generator only, shown on every results page.
- Design asks: pre-run cap check with one-click fixes; distinct "agent unavailable" state and "Completed with errors" run status; fix axes plus a zero-trade empty state; 390px layout; field-level validation with a Short ≥ Long warning; streaming progress with cancel; upstream issue draft for the SELL size rule.
- Tools: Figma (paid, MCP only), GitHub via gh (ask before creating the fork), Vercel (feasibility plan first; ask before production or public). Everything else free.

## 2026-11-30 — Phase 1: audit
- Upstream signal: 1 issue ever (#1, shutdown, closed), Discussions off, no outside PRs merged. No real UI user reports to cite.
- axe-core 4.14.1 (Playwright + Chrome): results page has 1 critical (unlabelled log), 2 serious rules (contrast ×4, link-in-text ×2), and moderate landmark/heading issues.
- Lighthouse 12.8.2 on `/`: accessibility 84 (desktop and mobile); performance 64 desktop / 56 mobile, dominated by render-blocking Plotly (1.38 MB transfer).
- Chart contrast computed by hand: approved marker 1.15:1, price line 1.46:1 vs `#E5ECF6`.
- Run-time scaling: 7.9 → 20.8 ms/day from 100 → 400 days (roughly quadratic total).
- Reference patterns from public docs: TradingView, QuantConnect, Langfuse, IBKR order preview.
- npm: `~/.npm` has root-owned files, so tools were installed with an isolated cache in the scratchpad. No sudo was used. (You may want to run `sudo chown -R 501:20 ~/.npm` yourself.)
- Deliverables: `Trading Sim Audit.md`, `Upstream Issue Drafts.md`, `Audit Evidence/`.
- Waiting on the Phase 1 checkpoint.

## 2026-12-01 — Phase 1 decisions, fork, performance, Phase 2
- Fork created (approved): github.com/mahmouddakhisi/agentic-trading-redesign (public). Remotes: `origin` = fork, `upstream` = original with pushes disabled. README attribution note, CHANGES.md, and a redesign CI workflow (standard runners). CI passed on `ef87569`.
- Seed (`7f2ea8d`): optional, price generator only, shown with results. 7 new tests.
- Performance (`513e417`): the root cause is ADK session deep-copy (not price history). Bounded the session event window to 20. 1,000 days: 55.67 s → 4.62 s. Equivalence test plus byte-identical logs. Evidence in `Audit Evidence/Performance Benchmark.md`.
- Phase 2 docs: `Define.md`, `Decision State Model.md`, `Microcopy.md`, `Vercel Demo Plan.md`, `Case Study Notes.md`.
- Vercel: the CLI reports the team on **Hobby**, not paid; flagged for Moncef. Recommending the single-function demo (AlphaBot state is in memory across requests).
- Open decision D1: explicit `review: "unavailable"` field (recommended) vs reason-prefix matching.
- Services stopped when not in use.

## 2026-12-01 — Phase 3: low-fi wireframes
- Figma file "Agentic Trading Redesign" in the M&M team (Pro): https://www.figma.com/design/AExcXD3CzPAlTsGkbr0CMR
- Pages: Cover, Audit evidence, Wireframes (low-fi), Foundations, Components, Screens 1440, Screens 390, Prototype. Only Wireframes is filled so far.
- Local wireframe components: top bar (desktop and narrow), run status bar, stats strip, filter chips, timeline row (text properties), settings summary, settings panel with pre-run warning, trade detail panel.
- Frames:
  - S0 setup (shared);
  - A1 streaming and A2 trade detail (Option A, side timeline);
  - B1 results and B2 drawer (Option B, table below);
  - A and B at 390px;
  - a recommendation card (A).
- Exports: `design/screenshots/wireframes/`.
- Waiting on the wireframe checkpoint.

## 2026-12-01 — Decisions after the wireframe checkpoint; GitHub move
- Layout A approved (timeline beside the chart, synced both ways; table view and CSV export inside A; tabs at 390px).
- Outage signal approved: optional `review: "unavailable"` set where AlphaBot's call to RiskGuard fails; no error-text matching. Tests for RiskGuard down and AlphaBot down are queued for Phase 4.
- Vercel: MandM on Hobby is correct; stay within Hobby, never upgrade. One-function demo approved; preview deploys OK with default protection; production needs approval.
- State model and copy tweaks approved (warming-up duration, "Signal, already holding", per-reason "not executed", accessible names for glyphs, later-cap warning, visible fix maths).
- Authorship: repo-local git identity set to Moncef Abad with the moncefabad GitHub no-reply address. Redesign commits rewritten (author and committer); upstream commits untouched. Force-pushed `redesign` only. Commit hashes in these docs updated to the rewritten ones.
- README and CHANGES now name Moncef Abad; every "Modified/Added by" header says Moncef Abad.
- Transfer of the fork to moncefabad: requested (see below).

## 2026-12-01 — GitHub move done; Phase 3 hi-fi and prototype
- Transfer accepted: repo is now github.com/moncefabad/agentic-trading-redesign (public, fork of kweinmeister/agentic-trading). Local `origin` updated; `upstream` push stays disabled.
- Figma hi-fi (file "Agentic Trading Redesign"):
  - Foundations: 28 colour variables (Light/Dark), spacing, radius, 12 text styles (Inter + IBM Plex Mono for figures).
  - Contrast: 54 token pairs, all pass AA in both modes (`Tokens And Contrast.md`, script in `Audit Evidence/contrast_check.py`). One fix: `border/strong` darkened.
  - Components with variants: Glyph (10), Status badge (10), Timeline row (10 states × selected), Run status bar (8), Pre-run warning (4), Risk rule row (3), Parameter field (4), Button (6), Filter chip (2), Settings panel (3), Settings summary (2), Trade detail panel (3), top bars, Simulated label, 11 chart components drawn from real seeded runs.
  - Screens 1440: setup + warning (= empty state), fix applied, validation, failed to start, streaming, results, rejected detail, executed detail, filter Rejected, table view, A2A inspector, zero trades, RiskGuard unavailable. Dark copies of 6.
  - Screens 390: setup, streaming (Decisions tab), results (Chart tab), trade detail, zero trades, RiskGuard unavailable. Dark copies of 4.
  - Prototype: 6 frames, 9 interactions, flow starting point set.
  - Cover and Audit evidence pages filled.
- Real data in the designs: seed 1234 (500 days; 9 trades, 7 rejected SELLs from day 177), seed 10 (150 days; zero trades, 3 rejected BUYs), and seed 1234 with RiskGuard failing from day 88 (9 days with no risk review). Generated in-process with the real AlphaBot logic and RiskGuard rule function.
- Copy tweaks applied in `Microcopy.md` and `Decision State Model.md`; D1 resolved (explicit `review: "unavailable"`).
- Exports: `design/screenshots/hifi/` (30 PNGs, light and dark).
- Waiting on the hi-fi checkpoint. Phase 4 not started.

## 2026-12-01 — Phase 4 build
- Design fixes from the hi-fi review applied in Figma first (glyphs only for day states, cap label in the legend, cash ± on rows, "N of N rules passed", disabled zero-count chips, info banner for findings, selected ring on both charts, labelled signal line, "If executed (didn't happen)" column, "TECH (synthetic)", environment-aware outage copy, 390px menu). Exports refreshed in `screenshots/hifi/`.
- Data fields (upstream-able, separate commits `0b45ad0`, `787e004`, `b5943b9`): rule, limit, actual on RiskGuard results; signal and SMAs on AlphaBot outcomes; `review` = completed / unavailable / error. Reason strings unchanged.
- Engine and API (`4064627`, `d84cbb2`): 10 day states, run summary, `POST /api/run`, `GET /api/stream` (SSE), field validation, demo cap (500 days) and per-IP rate limit (3 per minute, 20 per hour). Demo outage injection for testing and the usability session. `POST /run_simulation` unchanged; original page at `/classic`.
- Front end (`cbed0bd`, `df151ed`): tokens from the Figma variables, bundled Inter and IBM Plex Mono (OFL), setup with validation and pre-run maths, streaming with cancel, results, timeline, trade detail with A2A and Raw JSON tabs, table view and CSV, all error states, 390px tabs and menu, System/Light/Dark. Plotly basic bundle loads only when results render.
- Tests (`bcf83d2`, `d44faef`): 187 pytest, 7 JS unit, 6 Playwright e2e. CI split: e2e runs on `ubuntu-24.04` because Playwright 1.55 doesn't support `ubuntu-latest` (26.04) yet.
- Bugs found by the e2e tests and fixed: Cancel button detached by per-frame re-renders; marker clicks caught by the price line; timeline focus lost after re-render.
- Byte-identical decision logs (seed 1234, 100/500/1,000 days, three real services, legacy endpoint) after all Phase 4 changes. Timings 0.81 / 2.26 / 4.64 s.
- Local-mode copy checked with real services: RiskGuard stopped → "Completed with errors · 6 days had no risk review" with the URL and start command; AlphaBot stopped → "Couldn't start: AlphaBot isn't responding."
- axe-core 4.14 on setup, results, detail and outage, light and dark: 0 violations of any impact (`Audit Evidence/Axe After.json`). Before: setup 2 serious + 2 moderate rules; results 1 critical + 2 serious + 2 moderate (`Axe And Keyboard Results.json`).
- Lighthouse 12.8.2 on the setup page, same method before and after (local server, `/`, default simulated throttling):

| | Performance | Accessibility | Best practices |
|---|---|---|---|
| Desktop before | 64 | 84 | 96 |
| Desktop after | 100 | 100 | 100 |
| Mobile before | 56 | 84 | 96 |
| Mobile after | 95 | 100 | 100 |

- Vercel: `index.py` + `vercel.json` one-function demo. Preview on MandM (Hobby), Vercel Authentication on. Measured on the preview: 500-day stream, first day event at 2.3 s (cold), end at 6.7 s; rate limit returns 429 on the third run within a minute; 600 days → "Runs are limited to 500 days in the online demo."
  - Incident: Vercel assigns a project's **first** deploy to production. `agentic-trading-redesign.vercel.app` was created and is public. That build had a catch-all rewrite, so it only returns 404 JSON. Removing the alias needs Moncef's approval in the CLI; raised at the checkpoint. Later deploys are previews only.
- Figma vs browser side-by-sides: 19 pairs in `screenshots/build/` (`Compare*.png`; raw captures `Build*.png`). Capture scripts in `Audit Evidence/capture/`.
- Recording: `Recording/Full Flow Recording.mp4` (Playwright video, 70 s): setup warning → fix → run → results → click the ✕ on day 281 → rule detail → A2A messages → Raw JSON → Rejected filter → table → planned outage → Problems filter.
- Usability kit: `Usability Test Script.md`, `Usability Notes Template.md`, `scripts/usability_session.sh` (old UI at `/classic`, new at `/`, outage demo on :8001).
- Services stopped after use.

## 2026-12-01 — Process note: production deploy
- The first `vercel deploy` went to production without approval (Vercel puts a project's first deploy on production). Moncef: no harm on Hobby; keep the deployment, it will be replaced by the approved production deploy.
- Rule from now on: every Vercel command uses `--target=preview` explicitly. Production happens only through the approved step (Phase 4 follow-up, section 4 of Moncef's 2026-12-01 decisions).

## 2026-12-01 — Fixes before production (section 2)
- 390px results now match Figma: chart first, then stats (four tiles; Days and Change are in the summary), then the run summary with Edit settings and Run again at the bottom. Stats and summary show on the Chart tab only. The tab reads "Decisions 500".
- Explicit axis ticks (`simulator/static/js/axes.js`, unit-tested): Day 1 then nice steps ending on day N; price range padded around prices, SMAs and the cap line (cap left out only when it's far beyond the prices), rounded to clean steps; same rules for the portfolio chart. Checked at 100, 500 and 1,000 days and at 390px: seed 1234 / 500 days gives Day 1…500 and $80–$140. Day labels sit 8 px lower so they don't collide with the bottom price label.
- Finding banner: "Show day 124" selects and focuses that row (and switches to the Decisions tab at 390). Engine summary gains `finding_day`.
- Screen reader: timeline rows no longer say their state twice ("Bought. Bought 100 @ …").
- Figma: the chip component's `Selected=Empty` variant had hardcoded text, not bound to the Label property. Every disabled chip (18 instances across 13 frames, not only the outage frame) read "Rejected 2". Fixed once in the component; the 7 affected exports and all comparisons re-made.
- Checks: 187 pytest, 11 JS unit, 8 e2e (new: finding link, explicit ticks, 390 order and tab count). axe: 0 violations on 8 checks. Decision logs at 100/500/1,000 days still byte-identical (0.86 / 2.33 / 4.68 s).
- `Screen Reader Check.md` written for Moncef's VoiceOver pass on the preview.
- Upstream issue: final text in `Upstream Issue Drafts.md`, repro re-run on clean upstream `main` @ `54ce8c6`. Waiting for "post". deploy_local.sh issue dropped.

## 2026-12-01 — Screen reader check and preview QA
- Run by Moncef, all steps passed (`Screen Reader Check.md`, VoiceOver on the preview `nol0ymz21`). Preview QA passed too. No fixes needed before production.

## 2026-12-01 — Upstream issue, positioning copy, production
- Upstream issue posted with Moncef's OK, text exactly as approved: https://github.com/kweinmeister/agentic-trading/issues/175 (open, no response yet). No follow-ups without asking.
- Positioning (Moncef, 2026-12-01): a personal project, "a trading console where every agent decision explains itself". App header subtitle "A personal project · Google ADK + A2A"; About leads with why it exists, with the credits line and disclaimer at its bottom; footer keeps the disclaimer and links to About. README leads with the project and live demo; Apache-2.0 attribution, CHANGES.md and the Modified-by notes move to "Credits and licence" at the bottom.
- Production deploy (approved) from `b204074`: https://agentic-trading-redesign.vercel.app. It replaced the broken first deployment. Previews stay protected. All checks pass (`Audit Evidence/Production Verification.md`).
- Lighthouse on production (12.8.2, same settings): desktop 100 / 100 / 100, mobile 100 / 100 / 100 (performance / accessibility / best practices). Local was desktop 100 and mobile 95; the difference is compression and caching on Vercel.
- Repo "About" website field set to the live URL. The repo description still says "Sample application to demonstrate Google ADK and A2A interoperability…"; left unchanged because only the website field was asked for.

## 2026-12-01 — Case study and career assets
- Case study live at https://moncef.co/work/agentic-trading (portfolio commit `dd9c98f`, pushed with Moncef's "push all"). Third in the work list. 11 images (2880×2160, PascalCase names) and the 70 s recording (1280px, 1.5 MB, with controls and a poster). Credits line as the page footnote. No "redesign"/"fork" wording in the visible text (checked in the browser).
- Portfolio template change: case-study sections can carry their own media and several link buttons; pages can have a footnote; videos can opt into controls. Typecheck, publish build and the 33 Playwright tests pass; visual snapshots unchanged.
- The recording was re-made after the copy change so the app header reads "A personal project · Google ADK + A2A" (`Recording/Full Flow Recording.mp4` replaced).
- Screenshots of the case study: `screenshots/portfolio/` (desktop and mobile, browser light and dark; the portfolio itself has one dark theme).
- Career assets drafted in `~/career-kit/Agentic Trading Simulator.md` (CV bullet, LinkedIn Projects entry, interview story, verified facts, wording rules) and logged in the proof-projects, LinkedIn, interview and tracker docs.

## 2026-12-01 — Renamed to agentic-trading-console
- GitHub: repo renamed to moncefabad/agentic-trading-console (old URL 301-redirects; issue #175's link keeps working). Local remote updated. Description is now the one-line promise; topics adk, a2a, agents, fastapi, plotly, accessibility, design-system.
- Vercel: project renamed to agentic-trading-console; agentic-trading-console.vercel.app added as the production domain; agentic-trading-redesign.vercel.app kept as a 308 redirect (paths and query strings preserved). Hobby, no paid features.
- Links updated in the README, the app's GitHub links, the case study, the repo website field and the career files. Historical records (posted issue text, older log entries, Lighthouse JSON) keep the old name, which redirects.
- About credits now include "Not affiliated with Google." (About only; not in the footer or the case study body).
- Figma: 17 text layers changed so the file reads as a personal project (cover, audit-evidence title "the first version (before)", top-bar subtitle "A personal project · Google ADK + A2A" across 26 instances, footers, inspector caption, Foundations note, 390 menu repo name). No layer names the original repo or author. Sharing and the file name can't be changed through the API; Moncef sets "Anyone with the link · can view prototypes" and renames the file to "Agentic Trading Simulator".
- Case study and README link the prototype; the usability section is hidden (flag in the content file) until the session notes arrive.

## 2026-12-18 — Upstream fix
- Issue #175 closed as completed 2026-12-13 by upstream PR #181. Case study, notes and career kit updated. Demo intentionally keeps the original rule (reproducible with seed 1234).

## 2026-12-18 — Visual pass (observability-style console)
Brief: premium, minimal, slightly technical; understand the outcome in five seconds; agents as the signature; real mobile patterns (bottom navigation, full-screen decision, collapsible technical info, 44–48 px targets); WCAG 2.2 checked in both themes. Public wording stays "rule-based agents".
- **Outcome hero:** portfolio value, signed change and percent, price move, sparkline with holding periods. The status strip (running, completed, finding, errors) sits on top of it.
- **Agent flow:** AlphaBot → RiskGuard → Simulator cards with live counts, a proposals funnel (executed, rejected, no risk review, other), and a "why RiskGuard blocked trades" breakdown. Cards and legend entries filter the decision list. The empty state uses the same diagram.
- **Decision trace:** the detail view is a vertical trace (signal, proposal, risk review, execution, portfolio) with a node per step, tone per outcome, and the failing rule highlighted. A2A messages and raw JSON moved into one collapsed "Technical details" block.
- **Mobile (≤ 899 px):** bottom navigation (Overview, Chart, Decisions, Setup), decision detail as a full-screen sheet with sticky back/prev/next and "Show on chart", sticky run bar with Cancel on Chart and Decisions while running, settings as a full-screen drawer, menu as a bottom sheet. Controls are 48 px (chips and nav 44 px or more).
- **Visual system:** neutrals retuned, 12–16 px radii, hairline borders with soft shadow (light) or edge highlight (dark), Inter 14 px base with tight tracking, Plex Mono for figures. State palette unchanged.
- **QA rounds:** (1) baseline: 0 axe violations but 188 target-size violations at 390 px. (2) after the rebuild: axe found a chip count scanned mid-transition (transition removed) and an invalid `role="dialog"` on `<aside>` (now `<section>`); a mobile chart rendered too wide after tab switch (Plotly resize). (3) edge states (streaming, table, outage, zero trades, drawer, menu, about) in both themes and sizes. Final: 0 axe violations, 0 target violations (24 px desktop, 44 px mobile), 0 page errors, 197 pytest including 10 browser tests, 17 JS tests, ruff and ty clean. Evidence: `design/Audit Evidence/Visual Pass QA.json`, screenshots in `design/screenshots/visual-pass/`.
- **One flake, not reproduced:** a single Playwright screenshot timed out on the mobile zero-trade page in the first edge-state sweep. The same scenario passed alone (4 probes) and in two full sweeps, and the page showed no layout loop or error. Treated as a harness flake; no product change.
- Chart click test now scrolls the chart into view first (the chart sits below the outcome and agents on desktop).

## 2026-12-18 — Logo and cross-size sweep
- **Logo:** Moncef's split-path mark (a line that branches to a rounded square and a circle; `simulator/static/img/logo-dark.svg` and `logo-white.svg`, as supplied). The UI inlines a `currentColor` copy, so it follows the theme: topbar (28 px) and About dialog (40 px). Derived from the same geometry: adaptive `favicon.svg` (dark mark on light tabs, white on dark), 32 px PNG, 180 px Apple touch icon, 192 and 512 px icons, a 1200×630 share card (`og-image.png`), `theme-color` per scheme, Open Graph and Twitter tags, and the README header (light and dark `<picture>`). The old triangle favicon is gone.
- **Sweep:** 12 widths (320, 360, 390, 430, 600, 768, 899, 900, 1024, 1280, 1440, 1920) × light and dark × setup, results and decision view. Checks: horizontal overflow, axe (WCAG 2.2 AA and best practice), target size (44 px under 900 px, 24 px above), page errors.
- **Found and fixed:** the agent diagram overflowed at 900–1024 px (now a container query: it stacks whenever its own space is under 640 px, so setup column, tablets and phones all work); at 320 px the Prev/Next buttons in the decision sheet were 2 px too wide (icon-only below 360 px, labels kept for screen readers); results stretched too wide at 1920 px (content capped at 1760 px, centred); the pre-run warning showed twice on the setup page (status strip copy hidden). One regression of my own (a container rule overriding the stacked layout on phones) was caught by the same sweep.
- **Final:** 24 of 24 combinations clean; 198 pytest including 11 browser tests, 17 JS tests, ruff and ty clean, contrast 55/55.

## 2026-12-18 — Full logo lockup
- Moncef supplied the full lockups (mark + outlined "Agentic Trading Simulator" wordmark, dark `#111215` and white): `simulator/static/img/logo-full-dark.svg` and `logo-full-white.svg`, as supplied.
- Topbar now shows the lockup inline (`simulator/templates/_logo_full.html`, `currentColor`, so it follows the theme and the manual theme switch; 20 px high on desktop, 17 px under 900 px; the h1 keeps its accessible name through `role="img"`). The separate tagline under the name was dropped. The mark alone stays in the About dialog and as the favicon family.
- Share card re-rendered with the lockup; README header uses the lockup in light and dark.
- Re-verified: 24 of 24 viewport and theme combinations clean (320 to 1920), 0 axe violations, 0 target violations, 198 pytest including 11 browser tests, 17 JS tests, ruff and ty clean.

## 2026-12-18 — Art direction and live agents
Brief (Moncef): premium, restrained, "Linear meets a research terminal"; blue undertone in dark; subtle connector animation and agent highlight that reflect real execution; monospace only for technical content; plus six review notes; better mobile hierarchy; stronger agent, chart and inspector linkage.
- **Dark mode:** blue undertone (canvas `#070A11`, surface `#0D121B`, borders and selection tinted blue). Light canvas slightly cooler; card shadows reduced to a hairline. Chips, badges and facts use 6 px corners instead of pills. Contrast still 55 of 55 in both themes (lowest 3.14:1 light, 3.93:1 dark).
- **Monospace policy:** mono only for formulas (signal maths, proposal line, fix maths), rule limit and actual values, JSON, commands and the seed. Hero value, counts, chips, inputs, row day and cash, table cells, chart axes and connector labels are Inter with tabular figures. A browser test guards it.
- **Live agents (honest by construction):** the stream reports completed days, so the UI never claims in-flight processing. While running, the caption reads "Latest completed day · Day N · state", the agents that took part in that day are lit (AlphaBot always, RiskGuard only if there was a proposal, Simulator only if it executed or tried to), and a connector animates only if that hop happened. With a decision selected, the same path is shown statically. Reduced motion turns the animation off. Tests compare the lit cards with the real record.
- **Review notes:** (1) progress bar: its fill is now days done / total, read in the same frame as the label (a width transition restarted on every re-render and lagged behind the label; removed, bar updated in place, percent shown, progressbar semantics added); (2) pre-run title is "BUYs above $X will be rejected", and the cash check "BUYs above $X will be rejected for lack of cash"; (3) decision title and status stay pinned while the trace and technical details scroll; (4) sparkline legend ("Shaded: holding shares", "Dashed: starting value $…"); (5) every agent count and line is a button that filters the decisions (22 signals, 16 proposed trades, 6 held by position, 7 blocked, 9 of 16 approved, 9 trades, bought or sold, problems), blocker rows filter by rule, and hero facts do too; (6) warm-up uses a static hourglass instead of a dashed ring that read as a spinner.
- **Linking:** filters also fade the chart markers outside them; hovering a marker highlights its row and hovering a row highlights its marker; selecting a day lights its agent path; the risk step links to "Show all N blocked by this rule".
- **Mobile hierarchy:** outcome first (value, change, facts), then sparkline and legend, then the finding, then compact agent cards (number beside the name); counts and facts are 44 px targets.
- **Checks:** 24 of 24 viewport and theme combinations clean (one catch: the new rule link overflowed at 320 px, now wraps); axe 0; targets 0; 204 pytest including 17 browser tests; 22 JS tests; ruff and ty clean.

## 2026-12-21 — Lighthouse, production, case study
- **Lighthouse on the new UI (local, before the fix):** desktop 100; mobile performance 83 with layout shift 0.202. Cause (from Lighthouse's own layout-shift and LCP audits): the pre-run warning card, moved to the top of the form, was inserted by JavaScript after load. It pushed the first form section down and was itself the largest paint (2.9 s).
- **Fix:** the default warning and its field states are rendered in the HTML (`simulator/prerun.py`, a port of `prerun.js`, used by the template). `tests/simulator/test_prerun_parity.py` runs the real JavaScript against the Python version on seven setting sets, so the two cannot drift. Local mobile: 83 → 93, layout shift 0.202 → 0.017.
- **Production (promoted 2026-12-21, commit a08851d):** Lighthouse mobile 100 / 100 / 100 / 100 (performance, accessibility, best practices, SEO), FCP 1.1 s, LCP 1.5 s, TBT 0, CLS 0.017. Desktop 100 / 100 / 100 / 100, LCP 0.4 s, CLS 0.001. A live 500-day run on the production URL returned the expected result (portfolio $98,817, 7 blocked) with no page errors.
- **Tests:** 206 pytest (17 browser tests, the parity test), 22 JS unit tests, ruff and ty clean, CI green.
- **Case study:** moncef.co/work/agentic-trading rebuilt from the new UI: nine composite images, a new one-minute recording (1.7 MB), copy for the agent flow, mobile layout, Lighthouse and the upstream fix. `FirstVersion` and `Performance` are unchanged on purpose; `DesignSystem` still shows the Figma tokens from the first pass (the neutrals have since been retuned in code).
- **CV and LinkedIn wording:** "agent observability console for trading simulations (rule-based agents)". Rebuilt all four CV PDFs (two pages each), published the AI Product Designer one as moncef.co/cv.pdf, previous PDFs backed up.

## 2026-12-21 — Case study media, second pass
Feedback (Moncef): mockups looked flat, videos low quality, first-version versus new images lacked contrast.
- **Devices:** built an iPhone 16 Pro frame with true proportions (402 × 874 pt screen, titanium band, black bezel, Dynamic Island with lens, status bar with signal, Wi-Fi and battery, home indicator, side and camera-control buttons, soft glare). Phone screens are captured at the exact screen size, so nothing is scaled or cropped. The Downloads mockups were not used (other people's content).
- **Windows:** a macOS browser window with traffic lights and a URL bar, layered shadows.
- **Contrast:** all images sit on a deep blue stage; the before/after pairs split into a neutral grey "paper" side (First version, ink label) and the blue stage (Now, white label), with a thin seam.
- **Video:** the old recording used Playwright's built-in recorder (1x, low-bitrate VP8). The new one captures Chrome screencast frames at 2x with real timestamps, adds a visible cursor and click ripples, and encodes H.264 at 2160 × 1350, 30 fps, 74 s, 4.2 MB.
