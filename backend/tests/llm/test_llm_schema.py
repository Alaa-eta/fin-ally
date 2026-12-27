"""Structured output parsing."""

import json

import pytest
from litellm.llms.base_llm.base_utils import type_to_response_format_param
from pydantic import ValidationError

from app.llm.schema import LLMResponse


def test_full_response():
    response = LLMResponse.model_validate_json(
        '{"message": "Done", "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 1.5}],'
        ' "watchlist_changes": [{"ticker": "PYPL", "action": "add"}]}'
    )
    assert response.trades[0].quantity == 1.5
    assert response.watchlist_changes[0].action == "add"


def test_optional_fields_default_to_empty():
    response = LLMResponse.model_validate_json('{"message": "Hi"}')
    assert response.trades == []
    assert response.watchlist_changes == []


@pytest.mark.parametrize(
    "content",
    [
        "",
        "not json",
        '{"message": "cut off',
        '{"trades": []}',
        '{"message": "x", "trades": [{"ticker": "AAPL", "side": "hold", "quantity": 1}]}',
        '{"message": "x", "trades": [{"ticker": "AAPL", "side": "buy"}]}',
        '{"message": "x", "trades": [{"ticker": "AAPL", "side": "buy", "quantity": NaN}]}',
        '{"message": "x", "watchlist_changes": [{"ticker": "AAPL", "action": "drop"}]}',
    ],
)
def test_malformed_output_is_rejected(content):
    with pytest.raises(ValidationError):
        LLMResponse.model_validate_json(content)


def test_schema_sent_by_litellm_is_valid_for_strict_mode():
    json_schema = type_to_response_format_param(LLMResponse)["json_schema"]
    schema = json_schema["schema"]
    assert json_schema["strict"] is True
    for node in (schema, *schema["$defs"].values()):
        assert node["additionalProperties"] is False
        assert node["required"] == list(node["properties"])
    assert '"default"' not in json.dumps(schema)
