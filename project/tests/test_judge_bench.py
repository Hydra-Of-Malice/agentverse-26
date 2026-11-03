"""Offline lifecycle checks for the standalone reviewer benchmark."""
import asyncio
import os

import httpx
import pytest
from openai import AsyncOpenAI

from evals import judge_bench
from kavach.llm import LLM
from kavach.models import Verdict


@pytest.mark.parametrize("prior_effort", [None, "medium"])
@pytest.mark.parametrize("exit_mode", ["success", "error", "cancel"])
async def test_benchmark_closes_owned_client_and_restores_reasoning_effort(monkeypatch, prior_effort, exit_mode):
    if prior_effort is None:
        monkeypatch.delenv("KAVACH_REASONING_EFFORT", raising=False)
    else:
        monkeypatch.setenv("KAVACH_REASONING_EFFORT", prior_effort)
    client = AsyncOpenAI(api_key="local-client-lifecycle-fixture", max_retries=0,
                         http_client=httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200))))

    def own_llm(model):
        llm = LLM(model)
        llm._client = client
        return llm

    def make_judge(llm):
        async def judge(value):
            assert os.environ["KAVACH_REASONING_EFFORT"] == "low"
            if exit_mode == "error":
                raise RuntimeError("judge failed")
            if exit_mode == "cancel":
                raise asyncio.CancelledError()
            return Verdict.ALLOW, "local fixture"
        return judge

    monkeypatch.setattr(judge_bench, "LLM", own_llm)
    monkeypatch.setattr(judge_bench, "make_llm_judge", make_judge)
    try:
        if exit_mode == "success":
            rows, summary = await judge_bench.bench("local-test-model", "low")
            assert len(rows) == 6
        else:
            with pytest.raises(RuntimeError if exit_mode == "error" else asyncio.CancelledError):
                await judge_bench.bench("local-test-model", "low")
        assert client.is_closed()
        assert os.environ.get("KAVACH_REASONING_EFFORT") == prior_effort
    finally:
        await client.close()


async def test_benchmark_restores_reasoning_effort_if_judge_initialization_fails(monkeypatch):
    monkeypatch.setenv("KAVACH_REASONING_EFFORT", "medium")

    def fail_llm(model):
        raise RuntimeError("invalid model configuration")

    monkeypatch.setattr(judge_bench, "LLM", fail_llm)

    with pytest.raises(RuntimeError, match="invalid model configuration"):
        await judge_bench.bench("local-test-model", "low")
    assert os.environ["KAVACH_REASONING_EFFORT"] == "medium"
