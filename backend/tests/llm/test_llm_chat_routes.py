"""POST and GET /api/chat."""

import asyncio
import json

import litellm
import pytest

from app.llm import client as llm_client
from db import get_cash, get_chat_messages

BUY = {"message": "Buying", "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 2}]}


async def _post(client, message="Hi"):
    return await client.post("/api/chat", json={"message": message})


async def test_reply_executes_and_stores(client, fake_llm):
    fake_llm.content = json.dumps(BUY)
    response = await _post(client, "buy 2 AAPL")
    body = response.json()
    assert response.status_code == 200
    assert body["message"] == "Buying"
    assert body["trades"][0]["status"] == "executed"
    assert body["watchlist_changes"] == []

    user, assistant = get_chat_messages()
    assert (user.role, user.content, user.actions) == ("user", "buy 2 AAPL", None)
    assert (assistant.role, assistant.content) == ("assistant", "Buying")
    assert assistant.actions == {"trades": body["trades"], "watchlist_changes": []}


async def test_llm_request_uses_cerebras_and_structured_output(client, fake_llm):
    await _post(client)
    [call] = fake_llm.calls
    assert call["model"] == "openrouter/openai/gpt-oss-120b"
    assert call["extra_body"] == {"provider": {"order": ["cerebras"]}}
    assert call["response_format"] is llm_client.LLMResponse
    assert call["api_key"] == "test-key"
    assert call["max_completion_tokens"] == llm_client.MAX_COMPLETION_TOKENS


async def test_next_request_includes_earlier_failure(client, fake_llm):
    trade = {**BUY["trades"][0], "quantity": 1000}
    fake_llm.content = json.dumps({**BUY, "trades": [trade]})
    failed = (await _post(client)).json()["trades"][0]
    assert failed["status"] == "failed"
    await _post(client, "Did it work?")
    assert failed["error"] in json.dumps(fake_llm.calls[1]["messages"])


@pytest.mark.parametrize("message", ["", "x" * 4001])
async def test_message_length_is_validated(client, message):
    assert (await _post(client, message)).status_code == 422


async def test_missing_api_key(client, fake_llm, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY")
    response = await _post(client)
    assert response.status_code == 503
    assert "OPENROUTER_API_KEY" in response.json()["detail"]
    assert fake_llm.calls == []
    assert get_chat_messages() == []


@pytest.mark.parametrize("content", ["not json", None, '{"trades": []}'])
async def test_invalid_output(client, fake_llm, content):
    fake_llm.content = content
    response = await _post(client)
    assert response.status_code == 502
    assert isinstance(response.json()["detail"], str)
    assert get_chat_messages() == []
    assert get_cash() == 10000.0


async def test_truncated_reply(client, fake_llm):
    fake_llm.content = json.dumps(BUY)[:-10]
    assert (await _post(client)).status_code == 502
    assert get_chat_messages() == []
    assert get_cash() == 10000.0


async def test_provider_error(client, fake_llm):
    fake_llm.error = litellm.APIConnectionError("down", llm_provider="openrouter", model="m")
    assert (await _post(client)).status_code == 502
    assert get_chat_messages() == []


async def test_timeout(client, monkeypatch):
    async def slow(**kwargs):
        await asyncio.sleep(5)

    monkeypatch.setattr(litellm, "acompletion", slow)
    monkeypatch.setattr(llm_client, "TIMEOUT_SECONDS", 0.01)
    assert (await _post(client)).status_code == 502
    assert get_chat_messages() == []


async def test_mock_needs_no_key_and_trades_for_real(client, fake_llm, monkeypatch):
    monkeypatch.setenv("LLM_MOCK", "true")
    monkeypatch.delenv("OPENROUTER_API_KEY")
    body = (await _post(client, "buy 2 AAPL")).json()
    assert body["trades"][0]["status"] == "executed"
    assert get_cash() == 9800.0
    assert fake_llm.calls == []


async def test_history(client, fake_llm):
    assert (await client.get("/api/chat")).json() == {"messages": []}
    await _post(client)
    messages = (await client.get("/api/chat")).json()["messages"]
    assert [m["role"] for m in messages] == ["user", "assistant"]
    assert set(messages[0]) == {"id", "role", "content", "actions", "created_at"}
    assert messages[0]["actions"] is None
    assert messages[1]["actions"] == {"trades": [], "watchlist_changes": []}


async def test_history_returns_latest_50(client, fake_llm):
    for n in range(26):
        await _post(client, f"message {n}")
    messages = (await client.get("/api/chat")).json()["messages"]
    assert len(messages) == 50
    assert messages[0]["content"] == "message 1"
