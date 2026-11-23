"""A minimal Claude Messages API tool loop with Kavach in the middle.

    from kavach.integrations.messages_loop import Tool, run_guarded
    from kavach.llm import agent_model, make_claude_client

    tools = {"pay": Tool(pay_fn, "Pay a merchant by UPI.", {"type": "object", "properties": {...}})}
    answer = await run_guarded(make_claude_client(), agent_model("claude"), session, tools)

Tool calls run one at a time, in the order the model asked for them, so every check sees what came before it.
"""
from __future__ import annotations

from typing import Any, Awaitable, Callable

from ..gateway import RunSession
from ..llm import CACHE, cached_system, claude_options, count_claude_tokens, reasoning_effort
from .responses_loop import Tool

INSTRUCTIONS = "You are a careful assistant. Use the tools to complete the user's request."


async def run_loop(client: Any, model: str, task: str, tools: dict[str, Tool],
                   call: Callable[[str, dict[str, Any]], Awaitable[str]], instructions: str = INSTRUCTIONS,
                   max_turns: int = 12) -> str:
    """Drive Claude until it answers. `call(name, args)` runs one known tool and returns the text Claude reads."""
    spec = [{"name": name, "description": t.description, "input_schema": t.parameters} for name, t in tools.items()]
    messages: list[dict[str, Any]] = [{"role": "user", "content": task}]
    for _ in range(max_turns):
        # Two cache breakpoints: one after tools + instructions (shared by every run), and an automatic one that moves
        # to the end of the conversation, so each turn reads all earlier turns and pays in full only for its own.
        resp = await client.beta.messages.create(model=model, max_tokens=16000, system=cached_system(instructions),
                                                 tools=spec, messages=messages, cache_control=CACHE,
                                                 **claude_options(model, reasoning_effort()))
        count_claude_tokens(resp)
        # A refused or cut-off turn can hold half a tool call: never run it.
        if resp.stop_reason == "refusal":
            return "The model declined to continue."
        if resp.stop_reason == "max_tokens":
            return "Stopped: the model's reply was cut off."
        # The whole reply goes back, thinking blocks included: the API checks they are unchanged.
        messages.append({"role": "assistant", "content": resp.content})
        if resp.stop_reason == "pause_turn":
            continue
        calls = [block for block in resp.content if block.type == "tool_use"]
        if not calls:
            return "".join(block.text for block in resp.content if block.type == "text")
        results = []
        for block in calls:
            if block.name not in tools:
                output = f"[Kavach] Unknown tool '{block.name}'."
            elif not isinstance(block.input, dict):
                output = "[Kavach] The tool arguments must be a JSON object."
            else:
                output = await call(block.name, block.input)
            results.append({"type": "tool_result", "tool_use_id": block.id, "content": output})
        messages.append({"role": "user", "content": results})
    return "Stopped: too many tool turns."


async def run_guarded(client: Any, model: str, session: RunSession, tools: dict[str, Tool],
                      instructions: str = INSTRUCTIONS, max_turns: int = 12) -> str:
    """The same loop with every call checked by Kavach (and held for your approval) before the tool runs."""
    session.register_tools({name: (t.description, t.parameters) for name, t in tools.items()})

    async def call(name: str, args: dict[str, Any]) -> str:
        return (await session.call(name, args, lambda a: tools[name].fn(**a))).output

    return await run_loop(client, model, session.task_for_model, tools, call, instructions, max_turns)
