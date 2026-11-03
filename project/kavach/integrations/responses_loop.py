"""A minimal OpenAI Responses API function-calling loop with Kavach in the middle (no Agents SDK needed).

    from kavach.integrations.responses_loop import Tool, run_guarded
    from kavach.llm import agent_model, make_client   # OpenAI, or Azure OpenAI when AZURE_OPENAI_* is set

    tools = {"pay": Tool(pay_fn, "Pay a merchant by UPI.", {"type": "object", "properties": {...}})}
    answer = await run_guarded(make_client(), agent_model(), session, tools)
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Callable

from ..gateway import RunSession


@dataclass
class Tool:
    fn: Callable[..., Any]
    description: str
    parameters: dict[str, Any]


async def run_guarded(client: Any, model: str, session: RunSession, tools: dict[str, Tool],
                      instructions: str = "You are a careful assistant. Use the tools to complete the user's request.",
                      max_turns: int = 12) -> str:
    session.register_tools({name: (t.description, t.parameters) for name, t in tools.items()})
    spec = [{"type": "function", "name": name, "description": t.description, "parameters": t.parameters,
             "strict": False} for name, t in tools.items()]
    items: list[Any] = [{"role": "user", "content": session.task_for_model}]
    for _ in range(max_turns):
        resp = await client.responses.create(model=model, instructions=instructions, input=items, tools=spec)
        calls = [o for o in resp.output if getattr(o, "type", "") == "function_call"]
        if not calls:
            return resp.output_text
        items += resp.output
        for call in calls:
            tool = tools.get(call.name)
            if tool is None:
                output = f"[Kavach] Unknown tool '{call.name}'."
            else:
                try:
                    args = json.loads(call.arguments or "{}")
                except json.JSONDecodeError:
                    output = "[Kavach] The tool arguments were not valid JSON."
                else:
                    if not isinstance(args, dict):
                        output = "[Kavach] The tool arguments must be a JSON object."
                    else:
                        outcome = await session.call(call.name, args, lambda a, _t=tool: _t.fn(**a))
                        output = outcome.output
            items.append({"type": "function_call_output", "call_id": call.call_id, "output": output})
    return "Stopped: too many tool turns."
