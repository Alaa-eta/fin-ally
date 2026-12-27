"""Chat endpoints."""

import logging
from dataclasses import asdict

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.llm.chat import handle_chat
from app.llm.client import LLMError, LLMNotConfiguredError
from db import get_chat_messages

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatRequest(BaseModel):
    """A message from the user."""

    message: str = Field(min_length=1, max_length=4000)


@router.post("")
async def post_chat(body: ChatRequest, request: Request) -> dict:
    """Reply to a message and execute the actions in the reply."""
    state = request.app.state
    try:
        return await handle_chat(state.price_cache, state.market_source, body.message)
    except LLMNotConfiguredError as error:
        raise HTTPException(503, "Chat needs an OPENROUTER_API_KEY in .env") from error
    except LLMError as error:
        logger.warning("LLM call failed: %s", error)
        raise HTTPException(502, "The AI assistant is unavailable. Please try again.") from error


@router.get("")
async def get_chat() -> dict:
    """The latest 50 messages, oldest first."""
    return {"messages": [asdict(message) for message in get_chat_messages(limit=50)]}
