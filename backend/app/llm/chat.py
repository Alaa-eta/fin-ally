"""Handles one chat message from start to finish."""

import os

from app.llm.actions import execute_actions
from app.llm.client import call_llm
from app.llm.mock import mock_response
from app.llm.prompt import build_messages
from app.llm.schema import LLMResponse
from app.market import MarketDataSource, PriceCache
from db import add_chat_message, get_chat_messages


async def _get_reply(cache: PriceCache, message: str) -> LLMResponse:
    """Ask the LLM, or the mock when LLM_MOCK is true."""
    if os.environ.get("LLM_MOCK", "").lower() == "true":
        return mock_response(message)
    return await call_llm(build_messages(cache, get_chat_messages(), message))


async def handle_chat(cache: PriceCache, source: MarketDataSource, message: str) -> dict:
    """Get a reply, execute its actions, then store both messages."""
    reply = await _get_reply(cache, message)
    actions = await execute_actions(cache, source, reply)
    add_chat_message("user", message)
    add_chat_message("assistant", reply.message, actions)
    return {"message": reply.message, **actions}
