# Performance Benchmark

## Root cause

Run time grew roughly quadratically with run length. Profiling AlphaBot during a 400-day run (`python -m cProfile -m alphabot`, summary in `AlphaBot Profile Before.txt`) showed:

- AlphaBot's executor spent **14.2 s** in total.
- **12.75 s** of that was in `InMemorySessionService.get_session`, deep-copying the whole ADK session.
- That happens twice a day: once in the executor's own session lookup, once inside `Runner.run_async`.
- Each day adds events to the session, so each copy is bigger than the last.

The price history is **not** the cause. The simulator sends a fixed window of `long_sma + 20` prices (a bounded `deque`).

## Fix

AlphaBot reads only `session.state` (`should_be_long`, `rejected_trade_proposal`), never past events. The executor now:
- checks the session exists with `GetSessionConfig(num_recent_events=0)`;
- runs with `RunConfig(get_session_config=GetSessionConfig(num_recent_events=20))`.

State is stored separately and merged into every returned session, so decisions can't change. Only how much history is copied changes.

## Proof that decisions are unchanged

1. **Unit test:** `tests/alphabot/test_session_window_equivalence.py`.
   - Two real executors run 300 seeded days (seed 1234): one with full history (`window=None`, the original behaviour), one with window 20.
   - RiskGuard is the real rule function called in-process.
   - Every outcome (status, reason, proposal) and every executed trade must match.
   - The test also requires approvals, rejections and at least 2 trades, so it can't pass trivially.
2. **End to end:** with all three services, the decision logs (the simulator's day-by-day text log) for seed 1234 at 100, 500 and 1,000 days are **byte-identical** before and after (`cmp`).

## Timings

| Days | Before (median) | After (median) | Speed-up |
|---|---|---|---|
| 100 | 0.73 s | 0.46 s | 1.6× |
| 500 | 12.75 s | 2.24 s | 5.7× |
| 1,000 | 55.67 s | 4.62 s | 12.0× |

After the fix, per-day cost is flat at about 4.6 ms/day, so run time grows linearly.

Method:
- Wall-clock time of `POST /run_simulation` from a Python script (`time.perf_counter` around `urllib`).
- Settings: seed 1234, short SMA 5, long SMA 30, quantity 100, other defaults.
- 3 samples per length; medians reported. Raw samples are in `Benchmark Before.json` and `Benchmark After.json`.
- All three services local on an Apple M4 Pro, macOS 26.6, Python 3.12, uvicorn single worker.
- Services were started fresh before each set; samples ran back to back.
- "Before" is commit `8c59631`; "after" adds only the session-window change.
