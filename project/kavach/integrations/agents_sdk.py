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
