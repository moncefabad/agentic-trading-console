# Changes in this fork

This repository is an independent redesign by Moncef Abad of [kweinmeister/agentic-trading](https://github.com/kweinmeister/agentic-trading), licensed under the Apache License 2.0 (see [LICENSE](LICENSE)). It is not affiliated with Google or the original author.

As Apache-2.0 §4(b) requires, this file lists the files changed by Moncef Abad (2026). Modified source files also carry a short "Modified by Moncef Abad, 2026" header.

## Modified files

| File | Change |
|---|---|
| `README.md` | Added a note at the top about the independent redesign |
| `simulator/market.py` | Optional `seed`; a seeded run uses a private `random.Random` |
| `simulator/main.py` | Optional `sim_seed` form field; every run picks or uses a seed and returns it |
| `simulator/templates/index.html` | Seed field; seed shown with results |
| `simulator/static/style.css` | Seed note style |
| `tests/simulator/test_market.py`, `tests/simulator/test_main.py` | Seed tests |
| `alphabot/agent_executor.py` | Loads a bounded window of ADK session events per step (performance only; decisions unchanged) |
| `common/config.py` | `DEFAULT_ALPHABOT_SESSION_EVENT_WINDOW` |
| `tests/integration/test_compliance_integration.py` | AlphaBot runner mocks accept `run_config` |

## Added files

| File | Purpose |
|---|---|
| `CHANGES.md` | This list |
| `.github/workflows/redesign-tests.yml` | Runs ruff, ty and pytest on the `redesign` and `design/**` branches |
| `tests/alphabot/test_session_window_equivalence.py` | Proves the session window doesn't change decisions |
| `design/` | Audit, design notes, screenshots and evidence |
