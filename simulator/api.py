"""JSON and streaming API for the redesigned simulator UI.

Added by Moncef Abad, 2026. ``POST /run_simulation`` (the original HTML form
endpoint) is unchanged; these routes serve the new UI.
"""

import json
import os
import random
import time
from collections import defaultdict, deque
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError, model_validator
from sse_starlette.sse import EventSourceResponse

import common.config as defaults

from . import engine
from .inprocess import ALPHABOT_URL, RISKGUARD_URL, build_client, risk_tool_client

router = APIRouter(prefix="/api")

DEMO_MODE = os.environ.get("DEMO_MODE", "") == "1"
ENVIRONMENT = "demo" if DEMO_MODE else "local"


def demo_max_days() -> int | None:
    """Server-side run-length cap (DEMO_MAX_DAYS); None when unset locally."""
    raw = os.environ.get("DEMO_MAX_DAYS")
    if raw:
        return int(raw)
    return 500 if DEMO_MODE else None


FIELD_MESSAGES = {
    "alphabot_short_sma": "Short SMA must be a whole number of 1 or more.",
    "alphabot_long_sma": "Long SMA must be a whole number of 1 or more.",
    "alphabot_trade_qty": "Trade quantity must be a whole number of 1 or more.",
    "sim_days": "Days must be a whole number from 1 to {max}.",
    "sim_initial_cash": "Starting cash must be $0 or more.",
    "sim_initial_price": "Starting price must be more than $0.",
    "sim_volatility": "Volatility must be between 0% and 100% a day.",
    "sim_trend": "Drift must be between −10% and +10% a day.",
    "riskguard_max_pos_size": "Max trade size must be $0 or more.",
    "riskguard_max_concentration": "Max concentration must be between 0% and 100%.",
    "sim_seed": "Seed must be a whole number from 0 to 2,147,483,647.",
    "simulate_riskguard_outage_from_day": "Outage day must be a whole number of 1 or more.",
}


class RunRequest(BaseModel):
    """Run parameters for the API (same names and limits as the HTML form)."""

    alphabot_short_sma: int = Field(defaults.DEFAULT_ALPHABOT_SHORT_SMA, gt=0)
    alphabot_long_sma: int = Field(defaults.DEFAULT_ALPHABOT_LONG_SMA, gt=0)
    alphabot_trade_qty: int = Field(defaults.DEFAULT_ALPHABOT_TRADE_QTY, gt=0)
    sim_days: int = Field(defaults.DEFAULT_SIM_DAYS, gt=0, le=10000)
    sim_initial_cash: float = Field(defaults.DEFAULT_SIM_INITIAL_CASH, ge=0)
    sim_initial_price: float = Field(defaults.DEFAULT_SIM_INITIAL_PRICE, gt=0)
    sim_volatility: float = Field(defaults.DEFAULT_SIM_VOLATILITY, ge=0, le=1.0)
    sim_trend: float = Field(defaults.DEFAULT_SIM_TREND, ge=-0.1, le=0.1)
    riskguard_max_pos_size: float = Field(defaults.DEFAULT_RISKGUARD_MAX_POS_SIZE, ge=0)
    riskguard_max_concentration: int = Field(
        int(defaults.DEFAULT_RISKGUARD_MAX_CONCENTRATION * 100), ge=0, le=100
    )
    sim_seed: int | None = Field(None, ge=0, le=2**31 - 1)
    # Demo only: RiskGuard stops answering from this day (shows the outage state).
    simulate_riskguard_outage_from_day: int | None = Field(None, ge=1)
    alphabot_url: str = Field(defaults.DEFAULT_ALPHABOT_URL)
    riskguard_url: str = Field(defaults.DEFAULT_RISKGUARD_URL)

    @model_validator(mode="after")
    def _demo_cap(self) -> "RunRequest":
        cap = demo_max_days()
        if cap is not None and self.sim_days > cap:
            msg = f"sim_days above {cap}"
            raise ValueError(msg)
        return self


def field_errors(exc: ValidationError) -> dict[str, str]:
    """Map Pydantic errors to one friendly message per field."""
    cap = demo_max_days() or 10000
    out: dict[str, str] = {}
    for err in exc.errors():
        loc = err.get("loc") or ()
        name = str(loc[0]) if loc else ""
        if not name and "sim_days above" in str(err.get("msg", "")):
            name = "sim_days"
        msg = FIELD_MESSAGES.get(name, "Check this value.")
        if name == "sim_days" and demo_max_days():
            msg = f"Runs are limited to {cap} days in the online demo."
        out[name or "form"] = msg.format(max=cap)
    return out


class RateLimiter:
    """Best-effort per-IP limiter (per process): N runs per window."""

    def __init__(self, per_minute: int, per_hour: int) -> None:
        """Configure the minute and hour limits."""
        self.per_minute, self.per_hour = per_minute, per_hour
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        """Record a hit and return whether it is within the limits."""
        now = time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > 3600:
            q.popleft()
        recent = sum(1 for t in q if now - t <= 60)
        if recent >= self.per_minute or len(q) >= self.per_hour:
            return False
        q.append(now)
        return True


limiter = RateLimiter(
    per_minute=int(os.environ.get("DEMO_RUNS_PER_MINUTE", "3")),
    per_hour=int(os.environ.get("DEMO_RUNS_PER_HOUR", "20")),
)
_demo_client: Any = None


def _client_key(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() or (
        request.client.host if request.client else "unknown"
    )


def _parse(data: dict[str, Any]) -> tuple[RunRequest | None, dict[str, str] | None]:
    try:
        return RunRequest.model_validate(data), None
    except ValidationError as e:
        return None, field_errors(e)


def _engine_kwargs(req: RunRequest) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return (params, engine kwargs) for a validated request."""
    global _demo_client
    params = req.model_dump()
    seed = (
        req.sim_seed
        if req.sim_seed is not None
        else random.SystemRandom().randrange(1, 1_000_000)
    )
    params["sim_seed"] = seed
    kwargs: dict[str, Any] = {"seed": seed, "environment": ENVIRONMENT}
    outage = params.pop("simulate_riskguard_outage_from_day", None)
    if DEMO_MODE and outage:
        kwargs["riskguard_outage_from_day"] = outage
        params["simulated_riskguard_outage_from_day"] = outage
    if DEMO_MODE:
        if _demo_client is None:
            _demo_client = build_client()
        params["alphabot_url"], params["riskguard_url"] = ALPHABOT_URL, RISKGUARD_URL
        kwargs["http_client"] = _demo_client
    kwargs["alphabot_url"] = params["alphabot_url"].rstrip("/")
    return params, kwargs


def failed_to_start_copy(params: dict[str, Any]) -> dict[str, str]:
    """Run status for a run that couldn't reach AlphaBot before day 1."""
    if ENVIRONMENT == "demo":
        return {
            "state": "failed_to_start",
            "title": "Couldn't start: the demo agents didn't respond.",
            "detail": "Try again in a moment.",
        }
    return {
        "state": "failed_to_start",
        "title": "Couldn't start: AlphaBot isn't responding.",
        "detail": f"Start it with uv run python -m alphabot ({params['alphabot_url']}), then try again.",
    }


def _limited(request: Request) -> bool:
    return DEMO_MODE and not limiter.allow(_client_key(request))


RATE_LIMITED = {
    "state": "rate_limited",
    "title": "Too many runs in a short time.",
    "detail": "The online demo allows 3 runs a minute and 20 an hour. Try again shortly.",
}


@router.get("/config")
async def config() -> dict[str, Any]:
    """Defaults and limits the UI needs."""
    return {
        "environment": ENVIRONMENT,
        "max_days": demo_max_days() or 10000,
        "defaults": RunRequest().model_dump(),
    }


@router.post("/run")
async def run_json(request: Request) -> JSONResponse:
    """Run a whole simulation and return every day's record plus the summary."""
    req, errors = _parse(await request.json())
    if errors or req is None:
        return JSONResponse({"errors": errors}, status_code=422)
    if _limited(request):
        return JSONResponse(RATE_LIMITED, status_code=429)
    params, kwargs = _engine_kwargs(req)
    records: list[dict[str, Any]] = []
    summary: dict[str, Any] = {}
    try:
        ctx = risk_tool_client(kwargs["http_client"]) if DEMO_MODE else _nullcontext()
        with ctx:
            async for event in engine.run(params, **kwargs):
                if event["type"] == "day":
                    records.append(event["record"])
                elif event["type"] == "end":
                    summary = event["summary"]
    except engine.FailedToStartError as e:
        return JSONResponse(
            {**failed_to_start_copy(params), "error": str(e), "params": params},
            status_code=503,
        )
    return JSONResponse({"params": params, "records": records, "summary": summary})


class _nullcontext:
    def __enter__(self) -> None:
        return None

    def __exit__(self, *exc: object) -> None:
        return None


@router.get("/stream")
async def run_stream(request: Request) -> Any:
    """Stream a run as Server-Sent Events: start, day (one per day), end, error."""
    query = dict(request.query_params)
    req, errors = _parse({k: v for k, v in query.items() if v != ""})
    if errors or req is None:
        return JSONResponse({"errors": errors}, status_code=422)
    if _limited(request):
        return JSONResponse(RATE_LIMITED, status_code=429)
    params, kwargs = _engine_kwargs(req)

    async def events():
        ctx = risk_tool_client(kwargs["http_client"]) if DEMO_MODE else _nullcontext()
        try:
            with ctx:
                async for event in engine.run(
                    params, is_cancelled=request.is_disconnected, **kwargs
                ):
                    yield {
                        "event": event["type"],
                        "data": json.dumps(event, default=float),
                    }
        except engine.FailedToStartError as e:
            yield {
                "event": "failed",
                "data": json.dumps(
                    {**failed_to_start_copy(params), "error": str(e), "params": params}
                ),
            }

    return EventSourceResponse(events(), ping=15)
