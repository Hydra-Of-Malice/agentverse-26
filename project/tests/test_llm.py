"""Exercise model configuration and the real SDK HTTP boundary without remote calls or real keys."""
import json

import httpx
import pytest
from openai import AsyncOpenAI

from kavach.llm import LLM, agent_model, judge_model, load_env, make_client, provider, redact


@pytest.fixture(autouse=True)
def isolated_config(monkeypatch):
    for name in ("AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY", "OPENAI_API_KEY", "KAVACH_MODEL",
                 "KAVACH_JUDGE_MODEL", "KAVACH_AGENT_MODEL", "KAVACH_REASONING_EFFORT",
                 "KAVACH_MODEL_DAILY_CALLS"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("KAVACH_OFFLINE", "0")


def test_env_file_preserves_existing_configuration_and_ignores_comments(tmp_path, monkeypatch):
    path = tmp_path / ".env"
    path.write_text('\ufeff# ignored=value\nKAVACH_MODEL="from-file"\nKAVACH_JUDGE_MODEL=judge\nKAVACH_REASONING_EFFORT=\'low\'\n', encoding="utf-8")
    monkeypatch.setenv("KAVACH_MODEL", "from-process")
    load_env(path)
    assert judge_model() == "judge" and agent_model() == "from-process"
    assert LLM().effort == "low"


def test_offline_mode_disables_calls_even_with_a_configured_key(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-fixture-key-never-real")
    monkeypatch.setenv("KAVACH_OFFLINE", "1")
    assert LLM().enabled is False


@pytest.mark.parametrize("endpoint", ["https://resource.example", "https://resource.example/openai/v1/"])
async def test_azure_client_uses_v1_endpoint_once_and_wins_provider_precedence(monkeypatch, endpoint):
    monkeypatch.setenv("AZURE_OPENAI_ENDPOINT", endpoint)
    monkeypatch.setenv("AZURE_OPENAI_API_KEY", "azure-test-fixture")
    monkeypatch.setenv("OPENAI_API_KEY", "openai-test-fixture")
    assert provider() == "azure"
    client = make_client()
    try:
        assert str(client.base_url) == "https://resource.example/openai/v1/"
    finally:
        await client.close()


def response_payload(text):
    return {"id": "resp-test", "object": "response", "created_at": 1, "model": "test-model", "status": "completed",
            "output": [{"id": "msg-test", "type": "message", "status": "completed", "role": "assistant",
                        "content": [{"type": "output_text", "text": text, "annotations": []}]}]}


def local_llm(monkeypatch, handler):
    monkeypatch.setenv("OPENAI_API_KEY", "test-fixture-key-never-real")
    llm = LLM("test-model")
    llm._client = AsyncOpenAI(api_key="test-fixture-key-never-real", max_retries=0,
                             http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    return llm


async def test_structured_output_request_and_response_use_real_sdk(monkeypatch):
    requests = []

    def upstream(request):
        requests.append(json.loads(request.content))
        return httpx.Response(200, json=response_payload('{"vote":"allow"}'))

    llm = local_llm(monkeypatch, upstream)
    schema = {"type": "object", "properties": {"vote": {"type": "string"}}, "required": ["vote"], "additionalProperties": False}
    try:
        assert await llm.json("review", "action", schema, name="vote") == {"vote": "allow"}
        sent = requests[0]
        assert sent["model"] == "test-model" and sent["input"][0] == {"role": "system", "content": "review"}
        assert sent["text"]["format"] == {"type": "json_schema", "name": "vote", "schema": schema, "strict": True}
        assert sent["reasoning"] == {"effort": "low"} and llm.last_error is None
    finally:
        await llm.client.close()


@pytest.mark.parametrize("status,disabled", [(401, True), (403, True), (404, True), (429, False), (500, False)])
async def test_failed_provider_abstains_redacts_keys_and_only_disables_permanent_errors(monkeypatch, status, disabled):
    def upstream(request):
        return httpx.Response(status, json={"error": {"message": "bad test-fixture-key-never-real", "type": "server_error"}})

    llm = local_llm(monkeypatch, upstream)
    try:
        assert await llm.json("review", "action", {}) is None
        assert llm.enabled is not disabled
        assert llm.last_error and "test-fixture-key-never-real" not in llm.last_error
    finally:
        await llm.client.close()


async def test_malformed_model_output_abstains_and_can_recover(monkeypatch):
    count = 0

    def upstream(request):
        nonlocal count
        count += 1
        return httpx.Response(200, json=response_payload("not JSON" if count == 1 else '{"vote":"allow"}'))

    llm = local_llm(monkeypatch, upstream)
    try:
        assert await llm.json("review", "action", {}) is None
        assert llm.enabled and llm.last_error
        assert await llm.json("review", "action", {}) == {"vote": "allow"}
        assert llm.last_error is None
    finally:
        await llm.client.close()


async def test_startup_probe_reports_bad_credentials_without_claiming_availability(monkeypatch):
    llm = local_llm(monkeypatch, lambda request: httpx.Response(401, json={"error": {"message": "invalid key"}}))
    try:
        assert await llm.probe() is False
        assert llm.enabled is False and "AuthenticationError" in llm.last_error
    finally:
        await llm.client.close()


def test_error_redaction_removes_configured_and_pattern_keys(monkeypatch):
    monkeypatch.setenv("AZURE_OPENAI_API_KEY", "azure-sensitive-fixture")
    text = redact("bad azure-sensitive-fixture; provided: another-secret; sk-example123456")
    assert "azure-sensitive-fixture" not in text and "another-secret" not in text and "example123456" not in text


async def test_daily_call_budget_makes_the_reviewer_abstain(monkeypatch):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json=response_payload(json.dumps({"ok": True})))

    monkeypatch.setenv("KAVACH_MODEL_DAILY_CALLS", "1")
    llm = local_llm(monkeypatch, handler)
    assert llm.daily_limit == 1 and llm.enabled
    schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}
    assert await llm.json("s", "u", schema) == {"ok": True}
    assert await llm.json("s", "u", schema) is None
    assert len(calls) == 1 and llm.calls_today == 1 and "budget" in (llm.last_error or "")
    assert llm.enabled, "a spent budget is not a broken key"
    await llm._client.close()
