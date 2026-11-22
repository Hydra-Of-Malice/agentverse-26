"""OpenAI Agents SDK integration: wrap any `FunctionTool` so every call goes through Kavach.

    from agents import Agent, Runner
    from kavach import Kavach
    from kavach.integrations.agents_sdk import guard_tools

    kavach = Kavach.from_file("policy.yaml")
    session = kavach.start_run("run_1", task)
    agent = Agent(name="TravelDost", tools=guard_tools([book_trip, pay, send_email], session))
    await Runner.run(agent, session.task_for_model)

Blocked calls return Kavach's explanation to the model instead of running. Calls that need approval wait for the
human. Tool outputs come back with personal data replaced by handles and untrusted content clearly marked.
"""
from __future__ import annotations

import dataclasses
import json
from typing import Any

from ..gateway import RunSession
from ..models import Verdict


def guard_tools(tools: list[Any], session: RunSession) -> list[Any]:
    from agents import FunctionTool

    session.register_tools({t.name: (t.description, t.params_json_schema)
                            for t in tools if isinstance(t, FunctionTool)})
    guarded: list[Any] = []
    for tool in tools:
        if not isinstance(tool, FunctionTool):
            guarded.append(tool)  # hosted tools (web search, file search) run on OpenAI's side
            continue

        async def invoke(ctx: Any, args_json: str, _tool: FunctionTool = tool) -> str:
            try:
                args = json.loads(args_json or "{}")
            except json.JSONDecodeError:
                return "[Kavach] The tool arguments were not valid JSON."
            if not isinstance(args, dict):
                return "[Kavach] The tool arguments must be a JSON object."

            async def execute(final_args: dict[str, Any]) -> Any:
                return await _tool.on_invoke_tool(ctx, json.dumps(final_args, ensure_ascii=False))

            outcome = await session.call(_tool.name, args, execute)
            return outcome.output

        guarded.append(dataclasses.replace(tool, on_invoke_tool=invoke))
    return guarded


# -- the SDK's own hooks ---------------------------------------------------------------------------------------------

def _parse(args_json: Any) -> dict[str, Any] | None:
    try:
        args = json.loads(args_json or "{}") if isinstance(args_json, str) else dict(args_json or {})
    except (json.JSONDecodeError, TypeError, ValueError):
        return None
    return args if isinstance(args, dict) else None


def kavach_input_guardrail(session: RunSession):
    """A `ToolInputGuardrail` that checks every call with Kavach: blocks become rejections the model can read,
    approvals are left to `needs_approval` (see `kavach_needs_approval`), everything else is allowed."""
    from agents.tool_guardrails import ToolGuardrailFunctionOutput, ToolInputGuardrail

    async def guard(data: Any) -> Any:
        ctx = data.context
        args = _parse(getattr(ctx, "tool_arguments", "{}"))
        if args is None:
            return ToolGuardrailFunctionOutput.reject_content("[Kavach] The tool arguments must be a JSON object.")
        decision, _ = await session.check_cached(getattr(ctx, "tool_call_id", "") or "", ctx.tool_name, args)
        info = {"verdict": decision.verdict.value, "decision_id": decision.id, "risk": decision.risk,
                "findings": [f.rule for f in decision.findings]}
        if decision.verdict == Verdict.BLOCK:
            return ToolGuardrailFunctionOutput.reject_content(f"[Kavach] {decision.explanation}", info)
        return ToolGuardrailFunctionOutput.allow(info)
    return ToolInputGuardrail(guardrail_function=guard, name="kavach")


def kavach_needs_approval(session: RunSession, tool_name: str):
    """A `needs_approval` resolver for one tool: True when Kavach wants a person to decide."""
    async def needs_approval(ctx: Any, args: dict[str, Any], call_id: str) -> bool:
        decision, _ = await session.check_cached(call_id or "", tool_name, dict(args or {}))
        return decision.verdict == Verdict.NEEDS_APPROVAL
    return needs_approval


def native_guard(tools: list[Any], session: RunSession) -> list[Any]:
    """Attach Kavach through the SDK's own hooks instead of wrapping `on_invoke_tool`. The host resolves
    interruptions with `RunState.approve()` / `reject()`. This path checks and holds; it does not rehydrate vault
    handles or scan tool outputs, so use `guard_tools` when you need the full egress gate."""
    from agents import FunctionTool

    session.register_tools({t.name: (t.description, t.params_json_schema) for t in tools if isinstance(t, FunctionTool)})
    rail = kavach_input_guardrail(session)
    out: list[Any] = []
    for tool in tools:
        if not isinstance(tool, FunctionTool):
            out.append(tool)
            continue
        out.append(dataclasses.replace(tool, tool_input_guardrails=[*(tool.tool_input_guardrails or []), rail],
                                       needs_approval=kavach_needs_approval(session, tool.name)))
    return out
