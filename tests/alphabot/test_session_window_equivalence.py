"""Added by Moncef Abad, 2026.

The session event window must change speed only, never decisions.

Two real AlphaBotAgentExecutors run the same seeded market day by day: one
loads the full session history (the original behaviour, window=None) and one
loads a bounded window. RiskGuard is replaced by the real rule function called
in-process, so the test needs no network. Every step's outcome (status,
reason, proposal) and every executed trade must be identical.
"""

from typing import Any

import pytest
from a2a.helpers import get_data_parts, new_data_part
from a2a.server.agent_execution import RequestContext
from a2a.server.context import ServerCallContext
from a2a.server.events import EventQueueLegacy
from a2a.types import Message, Role
from a2a.types import SendMessageRequest as MessageSendParams
from google.adk.events import Event
from google.genai import types as genai_types

from alphabot.a2a_risk_tool import A2ARiskCheckTool
from alphabot.agent_executor import AlphaBotAgentExecutor
from common.models import AlphaBotTaskPayload, PortfolioState, RiskCheckPayload
from riskguard.rules import check_trade_risk_logic
from simulator.market import MarketDataSimulator
from simulator.portfolio import PortfolioState as SimPortfolio
from simulator.portfolio import TradeAction
from tests.conftest import get_executor_results

SEED = 1234
DAYS = 300
SHORT, LONG, QTY = 5, 30, 100


async def _local_risk_check(self, **kwargs: Any) -> Event:
    """Stand-in for the A2A call: same payload model, real rule function."""
    args = kwargs["args"]
    payload = RiskCheckPayload(
        trade_proposal=args["trade_proposal"],
        portfolio_state=args["portfolio_state"],
        max_pos_size=args["risk_params"]["max_pos_size"],
        max_concentration=args["risk_params"]["max_concentration"],
    )
    result = check_trade_risk_logic(
        payload.trade_proposal,
        payload.portfolio_state,
        payload.max_pos_size,
        payload.max_concentration,
    )
    return Event(
        author=self.name,
        content=genai_types.Content(
            parts=[
                genai_types.Part(
                    function_response=genai_types.FunctionResponse(
                        name=self.name,
                        response=result.model_dump(),
                    ),
                ),
            ],
        ),
        turn_complete=True,
    )


async def _run(window: int | None, context_id: str) -> tuple[list[dict], list[tuple]]:
    executor = AlphaBotAgentExecutor(session_event_window=window)
    market = MarketDataSimulator(history_size=LONG + 20, seed=SEED)
    portfolio = SimPortfolio(cash=100_000.0)
    outcomes: list[dict] = []
    trades: list[tuple] = []
    for day in range(1, DAYS + 1):
        price = market.next_price()
        portfolio.update_valuation(price)
        payload = AlphaBotTaskPayload(
            historical_prices=market.get_historical_prices(),
            current_price=price,
            portfolio_state=PortfolioState(
                cash=portfolio.cash,
                shares=portfolio.shares,
                total_value=portfolio.total_value,
            ),
            day=day,
            short_sma_period=SHORT,
            long_sma_period=LONG,
            trade_quantity=QTY,
        )
        message = Message(
            message_id=f"m-{day}",
            role=Role.ROLE_USER,
            parts=[new_data_part(payload.model_dump(mode="json"))],
            context_id=context_id,
        )
        queue = EventQueueLegacy()
        await executor.execute(
            RequestContext(
                ServerCallContext(),
                request=MessageSendParams(message=message),
                context_id=context_id,
                task_id=f"t-{day}",
            ),
            queue,
        )
        artifact_event, _ = await get_executor_results(queue)
        outcome = get_data_parts(artifact_event.artifact.parts)[0]
        outcomes.append(outcome)
        if outcome["status"] == "APPROVED":
            proposal = outcome["trade_proposal"]
            action = (
                TradeAction.BUY if proposal["action"] == "BUY" else TradeAction.SELL
            )
            if portfolio.execute_trade(
                action, int(proposal["quantity"]), proposal["price"]
            ):
                trades.append(
                    (day, proposal["action"], proposal["quantity"], proposal["price"])
                )
    return outcomes, trades


@pytest.mark.asyncio
async def test_session_window_gives_identical_decisions(monkeypatch) -> None:
    """Same seed and settings: bounded window and full history decide identically."""
    monkeypatch.setattr(A2ARiskCheckTool, "run_async", _local_risk_check)

    full_outcomes, full_trades = await _run(None, "ctx-full-history")
    windowed_outcomes, windowed_trades = await _run(20, "ctx-windowed")

    assert windowed_outcomes == full_outcomes
    assert windowed_trades == full_trades
    # Guard against a trivial pass: the run must include trades and a rejection.
    statuses = {o["status"] for o in full_outcomes}
    assert {"APPROVED", "REJECTED", "NO_ACTION"} <= statuses
    assert len(full_trades) >= 2
