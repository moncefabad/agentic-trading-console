"""Added by Moncef Abad, 2026: engine tests with the real agents hosted in-process."""

import httpx
import pytest

import common.config as defaults
from simulator import engine
from simulator.inprocess import (
    ALPHABOT_URL,
    RoutingTransport,
    build_client,
    risk_tool_client,
)


def params(days: int, **over) -> dict:
    p = {
        "alphabot_short_sma": defaults.DEFAULT_ALPHABOT_SHORT_SMA,
        "alphabot_long_sma": defaults.DEFAULT_ALPHABOT_LONG_SMA,
        "alphabot_trade_qty": defaults.DEFAULT_ALPHABOT_TRADE_QTY,
        "sim_days": days,
        "sim_initial_cash": defaults.DEFAULT_SIM_INITIAL_CASH,
        "sim_initial_price": defaults.DEFAULT_SIM_INITIAL_PRICE,
        "sim_volatility": defaults.DEFAULT_SIM_VOLATILITY,
        "sim_trend": defaults.DEFAULT_SIM_TREND,
        "riskguard_max_pos_size": defaults.DEFAULT_RISKGUARD_MAX_POS_SIZE,
        "riskguard_max_concentration": int(
            defaults.DEFAULT_RISKGUARD_MAX_CONCENTRATION * 100
        ),
        "riskguard_url": "http://127.0.0.1:8080",
        "alphabot_url": ALPHABOT_URL,
    }
    p.update(over)
    return p


async def collect(
    p: dict, seed: int, client: httpx.AsyncClient, environment: str = "local"
) -> tuple[list[dict], dict]:
    records, summary = [], {}
    with risk_tool_client(client):
        async for ev in engine.run(
            p,
            seed=seed,
            alphabot_url=ALPHABOT_URL,
            http_client=client,
            environment=environment,
        ):
            if ev["type"] == "day":
                records.append(ev["record"])
            elif ev["type"] == "end":
                summary = ev["summary"]
    return records, summary


def days_in(records: list[dict], state: str) -> list[int]:
    return [r["day"] for r in records if r["state"] == state]


@pytest.mark.asyncio
async def test_engine_matches_legacy_decisions_seed_1234() -> None:
    """Same seed as the legacy decision log: same trades and rejections on the same days."""
    records, summary = await collect(params(300), 1234, build_client())
    assert days_in(records, "bought") == [38, 57, 78, 100, 124]
    assert days_in(records, "sold") == [44, 63, 97, 112]
    assert days_in(records, "rejected") == [177, 234, 241, 287]
    assert days_in(records, "signal_no_trade") == [186, 240, 277]
    assert len(days_in(records, "warming_up")) == 29
    d177 = next(r for r in records if r["day"] == 177)
    assert d177["proposal"]["action"] == "SELL"
    assert d177["risk"]["rule"] == "max_position_size"
    assert d177["risk"]["limit"] == 10000.0
    assert d177["risk"]["actual"] == pytest.approx(10712.53, abs=0.01)
    assert d177["risk"]["review"] == "completed"
    assert d177["title"] == "Rejected · Max trade size"
    assert d177["reason"].endswith("Position stays open.")
    assert d177["prev_sma_short"] == pytest.approx(108.14, abs=0.01)
    assert d177["signal"] == "SELL"
    assert summary["state"] == "completed_with_finding"
    assert "from day 124 the position stayed open" in summary["finding"]
    assert summary["finding_day"] == 124


@pytest.mark.asyncio
async def test_engine_is_reproducible() -> None:
    """The same seed and settings give identical prices and states."""
    a, _ = await collect(params(120), 77, build_client())
    b, _ = await collect(params(120), 77, build_client())
    assert [(r["price"], r["state"]) for r in a] == [
        (r["price"], r["state"]) for r in b
    ]


@pytest.mark.asyncio
async def test_riskguard_down_is_never_shown_as_rejected() -> None:
    """With RiskGuard stopped, every proposal ends 'RiskGuard unavailable', never 'Rejected'."""
    records, summary = await collect(
        params(200), 1234, build_client(with_riskguard=False)
    )
    unavailable = days_in(records, "riskguard_unavailable")
    assert unavailable, "expected proposals with no risk review"
    assert days_in(records, "rejected") == []
    assert days_in(records, "bought") == [] and days_in(records, "sold") == []
    assert all(
        r["risk"]["review"] == "unavailable"
        for r in records
        if r["state"] == "riskguard_unavailable"
    )
    assert summary["state"] == "completed_with_errors"
    assert summary["title"].startswith("Completed with errors")
    assert f"from day {unavailable[0]}" in summary["detail"]
    assert "127.0.0.1:8080" in summary["detail"]


@pytest.mark.asyncio
async def test_riskguard_down_demo_copy_hides_addresses() -> None:
    """In the online demo, the outage copy has no internal address."""
    _, summary = await collect(
        params(120), 1234, build_client(with_riskguard=False), environment="demo"
    )
    assert summary["state"] == "completed_with_errors"
    assert "didn't respond" in summary["detail"]
    assert "127.0.0.1" not in summary["detail"]


class FailAfter(httpx.AsyncBaseTransport):
    """Fail AlphaBot's JSON-RPC calls after the first ``n`` succeed."""

    def __init__(self, inner: httpx.AsyncBaseTransport, n: int) -> None:
        self.inner, self.n, self.calls = inner, n, 0

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        if request.url.port == 8081 and request.url.path.endswith("/a2a/jsonrpc"):
            self.calls += 1
            if self.calls > self.n:
                msg = "All connection attempts failed"
                raise httpx.ConnectError(msg, request=request)
        return await self.inner.handle_async_request(request)


@pytest.mark.asyncio
async def test_alphabot_down_mid_run_marks_days_unavailable() -> None:
    """AlphaBot going away mid-run: those days end 'AlphaBot unavailable', run completes with errors."""
    base = build_client()
    client = httpx.AsyncClient(transport=FailAfter(base._transport, 50), timeout=30.0)
    with risk_tool_client(base):
        records, summary = [], {}
        async for ev in engine.run(
            params(80), seed=1234, alphabot_url=ALPHABOT_URL, http_client=client
        ):
            if ev["type"] == "day":
                records.append(ev["record"])
            elif ev["type"] == "end":
                summary = ev["summary"]
    assert days_in(records, "alphabot_unavailable") == list(range(51, 81))
    assert summary["state"] == "completed_with_errors"
    assert "AlphaBot didn't respond on 30 days" in summary["title"]


@pytest.mark.asyncio
async def test_alphabot_down_from_start_fails_to_start() -> None:
    """If AlphaBot can't be reached before day 1, the run fails to start."""
    client = httpx.AsyncClient(transport=RoutingTransport({}), timeout=5.0)
    with pytest.raises(engine.FailedToStartError):
        async for _ in engine.run(
            params(10), seed=1, alphabot_url=ALPHABOT_URL, http_client=client
        ):
            pass


@pytest.mark.asyncio
async def test_zero_trades_explains_the_cap() -> None:
    """Seed 10: no trades because every BUY was over the cap; the summary says why."""
    records, summary = await collect(params(150), 10, build_client())
    assert days_in(records, "bought") == []
    assert days_in(records, "rejected") == [51, 79, 89]
    assert days_in(records, "signal_no_trade") == [45, 77, 85, 106]
    assert {r["subtype"] for r in records if r["state"] == "signal_no_trade"} == {
        "nothing_to_sell"
    }
    assert summary["state"] == "completed_no_trades"
    assert (
        summary["detail"]
        == "The price stayed above $100.00 the whole run, so every BUY was over the $10,000 cap."
    )


@pytest.mark.asyncio
async def test_simulated_outage_from_day_88_matches_design() -> None:
    """Demo fault injection: RiskGuard stops answering on day 88 (seed 1234, 500 days)."""
    client = build_client()
    records, summary = [], {}
    with risk_tool_client(client):
        async for ev in engine.run(
            params(500),
            seed=1234,
            alphabot_url=ALPHABOT_URL,
            http_client=client,
            environment="demo",
            riskguard_outage_from_day=88,
        ):
            if ev["type"] == "day":
                records.append(ev["record"])
            elif ev["type"] == "end":
                summary = ev["summary"]
    assert days_in(records, "riskguard_unavailable") == [
        97,
        112,
        177,
        234,
        241,
        287,
        311,
        359,
        464,
    ]
    assert days_in(records, "rejected") == []
    assert len(days_in(records, "bought") + days_in(records, "sold")) == 5
    assert summary["title"] == "Completed with errors · 9 days had no risk review"
    assert summary["detail"].startswith("RiskGuard didn't respond from day 97.")
