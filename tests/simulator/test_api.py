"""Added by Moncef Abad, 2026: tests for the JSON/SSE API used by the new UI."""

import pytest
from fastapi.testclient import TestClient

from simulator import api
from simulator.inprocess import build_client
from simulator.main import app

client = TestClient(app)


@pytest.fixture
def demo_mode(monkeypatch):
    """Run the API as the online demo does: in-process agents, caps and limits."""
    monkeypatch.setattr(api, "DEMO_MODE", True)
    monkeypatch.setattr(api, "ENVIRONMENT", "demo")
    monkeypatch.setattr(api, "_demo_client", build_client())
    monkeypatch.setattr(api, "limiter", api.RateLimiter(per_minute=3, per_hour=20))
    monkeypatch.delenv("DEMO_MAX_DAYS", raising=False)


def test_config_exposes_defaults() -> None:
    body = client.get("/api/config").json()
    assert body["defaults"]["alphabot_trade_qty"] == 100
    assert body["environment"] in ("local", "demo")


def test_validation_errors_are_field_level() -> None:
    resp = client.post("/api/run", json={"alphabot_trade_qty": 0, "sim_seed": -1})
    assert resp.status_code == 422
    errors = resp.json()["errors"]
    assert (
        errors["alphabot_trade_qty"]
        == "Trade quantity must be a whole number of 1 or more."
    )
    assert errors["sim_seed"].startswith("Seed must be a whole number")


def test_demo_caps_run_length(demo_mode) -> None:
    resp = client.post("/api/run", json={"sim_days": 600})
    assert resp.status_code == 422
    assert (
        resp.json()["errors"]["sim_days"]
        == "Runs are limited to 500 days in the online demo."
    )


def test_demo_cap_reads_env(monkeypatch) -> None:
    monkeypatch.setenv("DEMO_MAX_DAYS", "250")
    assert api.demo_max_days() == 250


def test_run_returns_records_and_summary(demo_mode) -> None:
    resp = client.post("/api/run", json={"sim_days": 60, "sim_seed": 1234})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["records"]) == 60
    assert body["params"]["sim_seed"] == 1234
    assert body["records"][37]["state"] == "bought"
    assert body["records"][37]["a2a"]["request"]["day"] == 38
    assert body["summary"]["trades"] == 3


def test_demo_rate_limit(demo_mode) -> None:
    codes = [
        client.post("/api/run", json={"sim_days": 5, "sim_seed": 1}).status_code
        for _ in range(4)
    ]
    assert codes == [200, 200, 200, 429]


def test_stream_sends_start_days_and_end(demo_mode) -> None:
    with client.stream(
        "GET", "/api/stream", params={"sim_days": 35, "sim_seed": 1234}
    ) as resp:
        text = "".join(resp.iter_text())
    assert "event: start" in text
    assert text.count("event: day") == 35
    assert "event: end" in text


def test_failed_to_start_when_alphabot_unreachable() -> None:
    resp = client.post(
        "/api/run", json={"sim_days": 5, "alphabot_url": "http://127.0.0.1:9"}
    )
    assert resp.status_code == 503
    body = resp.json()
    assert body["state"] == "failed_to_start"
    assert "python -m alphabot" in body["detail"]


def test_rate_limiter_unit() -> None:
    lim = api.RateLimiter(per_minute=2, per_hour=3)
    assert [lim.allow("a") for _ in range(3)] == [True, True, False]
    assert lim.allow("b") is True


def test_classic_page_still_served() -> None:
    resp = client.get("/classic")
    assert resp.status_code == 200
    assert 'action="/run_simulation"' in resp.text
