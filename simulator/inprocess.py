"""Host AlphaBot and RiskGuard in the simulator's process (online demo only).

Added by Moncef Abad, 2026. The A2A messages are unchanged: both agents run
their normal A2A apps, and HTTP requests to their usual local addresses are
delivered in memory instead of over TCP. Locally, the three services still run
as separate processes; this module is used only when DEMO_MODE=1 and in tests.
"""

import contextlib
import contextvars
from collections.abc import Generator
from typing import Any

import httpx

ALPHABOT_URL = "http://127.0.0.1:8081"
RISKGUARD_URL = "http://127.0.0.1:8080"

# Demo-only fault injection: from this simulated day on, RiskGuard refuses
# connections, so the outage state can be shown without stopping a process.
CURRENT_DAY: contextvars.ContextVar[int] = contextvars.ContextVar(
    "current_day", default=0
)
RISKGUARD_OUTAGE_FROM_DAY: contextvars.ContextVar[int | None] = contextvars.ContextVar(
    "riskguard_outage_from_day", default=None
)


class RoutingTransport(httpx.AsyncBaseTransport):
    """Send each request to the in-memory app registered for its port."""

    def __init__(self, apps: dict[int, Any]) -> None:
        """Map port numbers to ASGI apps."""
        self._transports = {
            port: httpx.ASGITransport(app=app) for port, app in apps.items()
        }

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        """Route by port; an unknown port behaves like a refused connection."""
        transport = self._transports.get(request.url.port or 80)
        outage = RISKGUARD_OUTAGE_FROM_DAY.get()
        if (
            request.url.port == 8080
            and outage is not None
            and CURRENT_DAY.get() >= outage
        ):
            transport = None
        if transport is None:
            msg = f"All connection attempts failed ({request.url.host}:{request.url.port})"
            raise httpx.ConnectError(msg, request=request)
        return await transport.handle_async_request(request)


def build_client(
    *, with_riskguard: bool = True, with_alphabot: bool = True
) -> httpx.AsyncClient:
    """Build an httpx client that reaches in-process AlphaBot and RiskGuard."""
    from alphabot.__main__ import build_app as build_alphabot
    from riskguard.__main__ import build_app as build_riskguard

    apps: dict[int, Any] = {}
    if with_alphabot:
        apps[8081] = build_alphabot(ALPHABOT_URL)
    if with_riskguard:
        apps[8080] = build_riskguard(RISKGUARD_URL)
    return httpx.AsyncClient(transport=RoutingTransport(apps), timeout=30.0)


@contextlib.contextmanager
def risk_tool_client(client: httpx.AsyncClient) -> Generator[None, None, None]:
    """Point AlphaBot's A2A risk tool at ``client`` for the duration of the block."""
    from alphabot.a2a_risk_tool import A2ARiskCheckTool
    from alphabot.agent import root_agent

    tool = next(t for t in (root_agent.tools or []) if isinstance(t, A2ARiskCheckTool))
    previous = tool.httpx_client
    tool.httpx_client = client
    tool._a2a_sdk_clients.clear()
    try:
        yield
    finally:
        tool.httpx_client = previous
        tool._a2a_sdk_clients.clear()
