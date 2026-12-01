#!/usr/bin/env bash
# Added by Moncef Abad, 2026: one command for a usability session.
# Starts the three real services (RiskGuard, AlphaBot, simulator) plus a
# one-process demo instance for the planned-outage task. Ctrl+C stops all.
#
#   New UI:      http://127.0.0.1:8000/
#   Old UI:      http://127.0.0.1:8000/classic
#   Outage task: http://127.0.0.1:8001/  (Advanced > "Simulate a RiskGuard outage from day")
#
# To show the old UI during an outage, stop RiskGuard with the command this
# script prints, run a simulation at /classic, then restart it.
set -euo pipefail
cd "$(dirname "$0")/.."

pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; wait 2>/dev/null || true; echo "Stopped."; }
trap cleanup EXIT INT TERM

for port in 8000 8001 8080 8081; do
  if lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port $port is in use. Stop whatever is running there first." >&2
    exit 1
  fi
done

uv run python -m riskguard >/dev/null 2>&1 & pids+=($!); rg=$!
uv run python -m alphabot >/dev/null 2>&1 & pids+=($!)
uv run uvicorn simulator.main:app --host 127.0.0.1 --port 8000 >/dev/null 2>&1 & pids+=($!)
DEMO_MODE=1 DEMO_RUNS_PER_MINUTE=1000 DEMO_RUNS_PER_HOUR=10000 \
  uv run uvicorn simulator.main:app --host 127.0.0.1 --port 8001 >/dev/null 2>&1 & pids+=($!)

for _ in $(seq 1 60); do
  if curl -sf -o /dev/null http://127.0.0.1:8000/ && curl -sf -o /dev/null http://127.0.0.1:8001/ \
    && curl -sf -o /dev/null http://127.0.0.1:8080/.well-known/agent-card.json \
    && curl -sf -o /dev/null http://127.0.0.1:8081/.well-known/agent-card.json; then
    break
  fi
  sleep 1
done

cat <<MSG
Ready.
  New UI:      http://127.0.0.1:8000/
  Old UI:      http://127.0.0.1:8000/classic
  Outage task: http://127.0.0.1:8001/
To stop RiskGuard (old-UI outage): kill $rg
To start it again:                 uv run python -m riskguard
Press Ctrl+C to stop everything.
MSG
wait
