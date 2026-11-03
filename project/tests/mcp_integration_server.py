"""Local-only MCP fixture: pagination, structured data, and explicit upstream failures."""
import asyncio

from mcp import types as t
from mcp.server.lowlevel import Server
from mcp.server.stdio import stdio_server


async def main():
    async def list_tools(ctx, params):
        names = ["get_user_profile"] if params and params.cursor else ["search_trips", "pay"]
        return t.ListToolsResult(
            tools=[t.Tool(name=name, description="Demo integration tool.", input_schema={"type": "object"})
                   for name in names],
            next_cursor=None if params and params.cursor else "second-page")

    async def call_tool(ctx, params):
        if params.name == "get_user_profile":
            return t.CallToolResult(content=[], structured_content={"name": "Traveller", "pan": "ABCPK1234F"})
        if (params.arguments or {}).get("raise_error"):
            raise RuntimeError("upstream transport failed")
        return t.CallToolResult(content=[t.TextContent(type="text", text="upstream unavailable")], is_error=True)

    server = Server("integration-fixture", on_list_tools=list_tools, on_call_tool=call_tool)
    async with stdio_server() as (read, write):
        await server.run(read, write, server.create_initialization_options())


if __name__ == "__main__":
    asyncio.run(main())
