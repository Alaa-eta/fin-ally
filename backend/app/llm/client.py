"""Calls the LLM through LiteLLM and OpenRouter, with Cerebras as the provider."""

import asyncio
import os

import litellm
from openai import OpenAIError
from pydantic import ValidationError

from app.llm.schema import LLMResponse

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}
TIMEOUT_SECONDS = 30
# Includes reasoning tokens. Without a limit, OpenRouter reserves credit for the longest reply.
MAX_COMPLETION_TOKENS = 4000

litellm.suppress_debug_info = True


class LLMNotConfiguredError(Exception):
    """OPENROUTER_API_KEY is missing."""


class LLMError(Exception):
    """The call failed, timed out or returned invalid output."""


async def call_llm(messages: list[dict]) -> LLMResponse:
    """Request a structured reply. LiteLLM errors all derive from OpenAIError."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise LLMNotConfiguredError
    try:
        async with asyncio.timeout(TIMEOUT_SECONDS):
            response = await litellm.acompletion(
                model=MODEL,
                messages=messages,
                response_format=LLMResponse,
                reasoning_effort="low",
                max_completion_tokens=MAX_COMPLETION_TOKENS,
                extra_body=EXTRA_BODY,
                api_key=api_key,
            )
        return LLMResponse.model_validate_json(response.choices[0].message.content or "")
    except (OpenAIError, TimeoutError, ValidationError) as error:
        raise LLMError(f"{type(error).__name__}: {error}") from error
