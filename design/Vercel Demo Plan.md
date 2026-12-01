# Vercel Demo Plan

Status: **proposal. Nothing deployed.** Needs approval before any deploy.

## 1. Your plan, checked

- The Vercel CLI (`vercel pricing`, CLI 68.0.0) reports team **MandM** (`mahmouds-projects-afaed017`) on **Hobby**, not a paid plan. Please confirm whether a different team or account is the paid one.
- This plan is written for Hobby. It also works on Pro.
- On Hobby, exceeding a quota pauses the project instead of billing, so the demo can't create charges. On Pro, overages bill.

Hobby limits that matter here (Vercel's public pricing table via the CLI, and the Functions docs):

| Limit | Hobby | What it means for us |
|---|---|---|
| Function max duration | 300 s (default = max) | A 500-day run is expected to take 5–10 s (see §4) |
| Instance | 2 GB / 1 vCPU, fixed | Fine |
| Fluid Active CPU | 4 h / month included | About 2,900 runs of 500 days, at ~5 s CPU each (estimate) |
| Invocations | 1M / month | Not a constraint |
| Firewall rate-limit requests | 1M / month included; up to 3 custom rules | One rate-limit rule fits for free |
| Python bundle | 500 MB uncompressed | Local site-packages is 253 MB *including* dev tools; to confirm at build |
| Use | Personal, non-commercial | A portfolio demo fits |

## 2. The constraint that decides the architecture

AlphaBot keeps per-run state (`should_be_long`, last rejected proposal) in an **in-memory ADK session**, keyed by the run's A2A `context_id`. Each simulated day is a separate A2A request.

On serverless, consecutive requests can land on different instances. A new instance has an empty session, so AlphaBot would "forget" it holds a position. **Decisions would silently change.** Any architecture where AlphaBot is its own function hits this, unless state moves to an external store, which is a Marketplace add-on and therefore out.

## 3. Options

| | A. Vercel Services (3 Python services, one project) | B. Three separate projects | C. One function, agents in-process (recommended) |
|---|---|---|---|
| AlphaBot state across days | **Breaks** (no instance affinity) | **Breaks** | Safe: the whole run is one invocation |
| A2A realism | Real HTTP between services (private bindings) | Real public HTTP | Real A2A JSON-RPC messages, agent cards and tasks; only the TCP hop is replaced by an in-process transport |
| Latency per day | +2 network hops | +2 public hops | none |
| Cold starts | Up to 3 per run | Up to 3 per run, 3 projects | 1 |
| Changes to code | URLs and bindings | URLs, CORS | Small: inject an httpx client into the simulator, plus a demo entrypoint |
| Rate limiting | per service | per project | one place |

**Recommendation: C**, as a *demo entrypoint only*. Locally, the three services stay exactly as they are (`deploy_local.sh`, three ports).
- The entrypoint mounts the Simulator, AlphaBot and RiskGuard apps (their existing `create_app` factories) in one FastAPI process.
- Both A2A clients (Simulator→AlphaBot and AlphaBot→RiskGuard) get an `httpx.AsyncClient` with a small transport that sends `127.0.0.1:8081` to the AlphaBot app and `:8080` to the RiskGuard app in memory. AlphaBot's risk tool already has an `httpx_client` setter.
- The case study and README will say this plainly: "In the online demo, all three agents run in one function; the A2A messages are the same, only the network hop is replaced."

## 4. Streaming, duration and cold starts

- **SSE.** The timeline uses `sse-starlette`, already a dependency, from a FastAPI route in a Python function on Fluid Compute. Vercel documents zero-config streaming for functions, but I haven't confirmed buffering behaviour for **Python** ASGI streaming in the docs. **I'll verify it on a preview deploy.** If it buffers, the fallback is the same endpoint returning the complete run, with the progress UI degrading to a spinner, plus a note.
- **Duration** (local, Apple M4 Pro, after the performance fix): 500 days 2.24 s and 1,000 days 4.62 s. That includes HTTP between three local processes, which C removes. A Vercel Standard instance (1 vCPU) is slower than an M4 Pro; I estimate 2–4×, so **5–10 s for 500 days**, 30× under the 300 s limit. To be measured on preview.
- **Cold start.** Importing all three services takes ~1.0 s warm on this machine (3 samples). On a cold Vercel instance expect a few seconds (estimate). The UI shows "Starting the agents…" before day 1. Fluid reuses warm instances, so only the first run after idle pays it.
- **Cancel.** The client closes the EventSource. The server checks `request.is_disconnected()` between days and stops. No reliance on Vercel's opt-in `supportsCancellation`.

## 5. Spend guards (all free)

1. **`DEMO_MAX_DAYS`** (default 500), enforced server-side on both endpoints; the UI caps the slider. Requests above it get a 422 with field-level copy.
2. **In-app rate limit**: a per-IP token bucket in memory (e.g. 3 runs/minute, 20/hour) and at most 2 concurrent runs per instance, returning 429 with a calm message. Best-effort per instance.
3. **Optional: one Vercel Firewall rate-limit rule** on `/api/run*` (Hobby includes 1M rate-limit requests/month and up to 3 custom rules). It's a dashboard setting, so I'd ask before adding it.
4. **No LLM, no keys.** Both agents are deterministic Python. Nothing to mock, nothing to bill.
5. **Hobby quota pause.** At worst the demo pauses, and the recording is the fallback.

## 6. Steps (each needs your OK where marked)

1. Build the demo entrypoint, client injection, `DEMO_MAX_DAYS` and the rate limiter, with tests. This is Phase 4 work on `redesign`.
2. **Preview deploy** to a new project `agentic-trading-redesign` on the default `*.vercel.app` URL, to verify SSE, timings and cold start. *Your message was cut off at "Preview deploys for testing", so I'm treating preview deploys as allowed. Please confirm.*
3. Report the measured numbers.
4. **Production deploy: only with your approval.** **Making it public: only with your approval.** No domains bought; a moncef.co subdomain only if you approve.
