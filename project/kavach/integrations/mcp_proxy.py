"""`kavach-mcp`: an MCP proxy server. Any MCP client (the Agents SDK, Codex, ChatGPT desktop, Cursor...) talks to
Kavach, and Kavach talks to the real MCP server. Every `tools/call` passes through the gateway, and every
`tools/list` is re-pinned so a tool whose definition changes later (a rug-pull) is caught.

    kavach-mcp --policy policy.yaml --task "Book my Goa bus" -- python my_mcp_server.py

Client config (e.g. Agents SDK `MCPServerStdio`, or an IDE's mcp.json):

    {"command": "kavach-mcp", "args": ["--policy", "policy.yaml", "--", "python", "my_mcp_server.py"]}

Over stdio there is nobody to ask, so actions that need approval are denied by default (`--on-approval deny`).
Use `--on-approval allow` only for trusted, attended sessions.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any

from ..gateway import Kavach


def _text(result: Any) -> str:
    parts = []
    for c in getattr(result, "content", []) or []:
        parts.append(getattr(c, "text", None) or str(c))
    structured = getattr(result, "structured_content", None)
    if structured is not None:
        parts.append(json.dumps(structured, ensure_ascii=False, default=str))
    return "\n".join(parts)


async def serve(upstream: list[str], policy: str, task: str, on_approval: str, audit_dir: str | None) -> None:
    from mcp import ClientSession, StdioServerParameters
    from mcp import types as t
    from mcp.client.stdio import stdio_client
    from mcp.server.lowlevel import Server
    from mcp.server.stdio import stdio_server

    kavach = Kavach.from_file(policy, audit_dir=audit_dir)
    kavach.approvals.auto = (lambda a: True) if on_approval == "allow" else (lambda a: False)
    params = StdioServerParameters(command=upstream[0], args=upstream[1:], env=dict(os.environ))
    async with stdio_client(params) as (r, w):
        async with ClientSession(r, w) as up:
            await up.initialize()
            session = kavach.start_run(f"mcp_{os.getpid()}", task, agent="mcp-client")

            async def list_upstream():
                tools, cursor, seen = [], None, set()
                while True:
                    page = await up.list_tools(params=t.PaginatedRequestParams(cursor=cursor) if cursor else None)
                    tools.extend(page.tools)
                    cursor = page.next_cursor
                    if not cursor:
                        break
                    if cursor in seen:
                        raise ValueError("Upstream MCP server repeated a tool-list pagination cursor.")
                    seen.add(cursor)
                session.register_tools({x.name: (x.description or "", x.input_schema) for x in tools})
                return tools

            await list_upstream()

            async def on_list_tools(ctx: Any, params: Any) -> Any:
                return t.ListToolsResult(tools=await list_upstream())

            async def on_call_tool(ctx: Any, params: Any) -> Any:
                upstream_failed = False

                async def execute(args: dict[str, Any]) -> str:
                    nonlocal upstream_failed
                    try:
                        result = await up.call_tool(params.name, args)
                        text = _text(result)
                        if result.is_error:
                            raise RuntimeError(text or "The upstream MCP tool reported an error.")
                        return text
                    except Exception:
                        upstream_failed = True
                        raise  # the gateway records the failure and voids any payment hold

                outcome = await session.call(params.name, dict(params.arguments or {}), execute)
                return t.CallToolResult(content=[t.TextContent(type="text", text=outcome.output)],
                                        is_error=not outcome.executed or upstream_failed)

            server = Server("kavach-mcp", version="0.1.0",
                            instructions="Tool calls are checked by Kavach before they reach the real server.",
                            on_list_tools=on_list_tools, on_call_tool=on_call_tool)
            async with stdio_server() as (sr, sw):
                await server.run(sr, sw, server.create_initialization_options())


def main(argv: list[str] | None = None) -> None:
    argv = list(sys.argv[1:] if argv is None else argv)
    upstream: list[str] = []
    if "--" in argv:
        i = argv.index("--")
        argv, upstream = argv[:i], argv[i + 1:]
    ap = argparse.ArgumentParser(prog="kavach-mcp", description=__doc__.split("\n\n")[0])
    ap.add_argument("--policy", default=os.getenv("KAVACH_POLICY", "policy.yaml"))
    ap.add_argument("--task", default=os.getenv("KAVACH_TASK", ""), help="the user's request (fixes the mandate)")
    ap.add_argument("--on-approval", choices=["deny", "allow"], default="deny")
    ap.add_argument("--audit-dir", default=os.getenv("KAVACH_AUDIT_DIR"))
    ap.add_argument("--upstream", nargs=argparse.REMAINDER, help="alternative to `-- cmd args`")
    ns = ap.parse_args(argv)
    upstream = upstream or (ns.upstream or [])
    if not upstream:
        ap.error("give the upstream MCP server command after `--`")
    if not Path(ns.policy).exists():
        ap.error(f"policy file not found: {ns.policy}")
    asyncio.run(serve(upstream, ns.policy, ns.task, ns.on_approval, ns.audit_dir))


if __name__ == "__main__":
    main()
