"""Alert webhooks: Kavach POSTs one signed message per security event to Slack, Discord or any JSON receiver.

Summaries come from the deterministic read-back and findings, never from a model. Every request carries
`X-Kavach-Event` and `X-Kavach-Signature: sha256=<HMAC of the body with the Kavach signing secret>`, so a
receiver can verify who sent it.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import os
from typing import Any
from urllib.parse import urlsplit

import httpx

from ..gateway import Kavach

log = logging.getLogger("kavach.webhook")
DEFAULT_EVENTS = ("block", "approval_requested", "approval_resolved", "injection_detected", "audit_tamper",
                  "guard_changed")
FORMATS = ("json", "slack", "discord")


def _kind(event: dict[str, Any]) -> str | None:
    """The alert kind of a bus event, or None when it is not an alert. `decision` events alert only on block."""
    t = event.get("type")
    if t == "decision":
        return "block" if event["data"]["decision"]["verdict"] == "block" else None
    return t if t in DEFAULT_EVENTS else None


def summarize(event: dict[str, Any]) -> str | None:
    """One line of plain text for an alert event, or None when the event is not an alert."""
    kind = _kind(event)
    if kind is None:
        return None
    d = event.get("data") or {}
    run = event.get("run_id", "?")
    if kind == "block":
        dec = d["decision"]
        action = dec.get("action") or {}
        dest = ", ".join(x.split(":", 1)[-1] for x in action.get("destinations", [])[:2])
        text = (f"🛑 Kavach blocked `{action.get('tool', '?')}`" + (f" → {dest}" if dest else "")
                + f" in {run}. {dec.get('explanation', '')}")
    elif kind in ("approval_requested", "approval_resolved"):
        a = d.get("approval") or {}
        rows = "; ".join(f"{r['label']}: {r['value']}" for r in a.get("readback", [])[:3])
        if kind == "approval_requested":
            text = f"✋ Approval needed in {run}: {rows}. {a.get('explanation', '')}"
        else:
            text = "✅ Approved" if a.get("status") == "approved" else f"❌ {str(a.get('status', 'denied')).capitalize()}"
            text += f" via {a.get('resolved_by') or '?'} in {run}: {rows}"
    elif kind == "injection_detected":
        markers = ", ".join(d.get("markers") or [])
        text = f"⚠️ Content on {d.get('source')} tried to instruct the agent ({markers}) in {run}."
    elif kind == "audit_tamper":
        text = f"🧪 Flight recorder entry #{d.get('seq')} of {run} was altered (tamper demo)."
    else:  # guard_changed
        if d.get("paused"):
            text = f"⏸ All agents paused by {d.get('by', '?')}" + (f": {d['reason']}" if d.get("reason") else "")
        else:
            text = f"▶️ Agents resumed by {d.get('by', '?')}"
    return text.strip()[:280]


class WebhookAlerter:
    """Subscribes to the event bus and delivers one signed POST per matching alert, with a short retry.

    The bus subscription is taken when the alerter is created, so nothing published between construction and the
    first `run()` is lost. `run()` releases it when cancelled; a later `run()` on the same instance listens again
    from the moment its task is scheduled, so events published before that are not delivered.
    """

    def __init__(self, kavach: Kavach, url: str, fmt: str = "json", events: tuple[str, ...] = DEFAULT_EVENTS,
                 transport: httpx.AsyncBaseTransport | None = None, backoff: tuple[float, ...] = (0.5, 2.0)) -> None:
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError("KAVACH_WEBHOOK_URL must be an http(s) URL")
        if fmt not in FORMATS:
            raise ValueError(f"KAVACH_WEBHOOK_FORMAT must be one of {', '.join(FORMATS)}")
        self.k, self.url, self.fmt = kavach, url, fmt
        self.host = parts.hostname
        unknown = [e for e in events if e not in DEFAULT_EVENTS]
        if unknown:
            log.warning("webhook: ignoring unknown event names %s", ", ".join(unknown))
        self.events = tuple(e for e in events if e in DEFAULT_EVENTS) or DEFAULT_EVENTS
        self.transport, self.backoff = transport, tuple(backoff)
        self.sent = self.failed = 0
        self.last_error: str | None = None
        self._inflight = 0
        self._queue: asyncio.Queue | None = self.k.events.subscribe()

    @classmethod
    def from_env(cls, kavach: Kavach) -> "WebhookAlerter | None":
        url = os.getenv("KAVACH_WEBHOOK_URL", "").strip()
        if not url:
            return None
        events = tuple(e.strip() for e in os.getenv("KAVACH_WEBHOOK_EVENTS", "").split(",") if e.strip()) \
            or DEFAULT_EVENTS
        return cls(kavach, url, fmt=os.getenv("KAVACH_WEBHOOK_FORMAT", "json").strip() or "json", events=events)

    def payload(self, event: dict[str, Any]) -> dict[str, Any]:
        text = summarize(event) or ""
        if self.fmt == "slack":
            return {"text": text}
        if self.fmt == "discord":
            return {"content": text}
        return {"event": _kind(event), "run_id": event.get("run_id"), "ts": event.get("ts"), "summary": text,
                "data": event.get("data")}

    def status(self) -> dict[str, Any]:
        return {"enabled": True, "host": self.host, "format": self.fmt, "events": list(self.events),
                "sent": self.sent, "failed": self.failed, "last_error": self.last_error}

    async def _post(self, client: httpx.AsyncClient, event: dict[str, Any]) -> None:
        body = json.dumps(self.payload(event), ensure_ascii=False, default=str).encode("utf-8")
        headers = {"Content-Type": "application/json", "X-Kavach-Event": _kind(event) or "",
                   "X-Kavach-Signature": "sha256=" + hmac.new(self.k.secret, body, hashlib.sha256).hexdigest()}
        for attempt in range(1 + len(self.backoff)):
            try:
                resp = await client.post(self.url, content=body, headers=headers)
                if resp.status_code < 400:
                    self.sent += 1
                    self.last_error = None
                    return
                self.last_error = f"HTTP {resp.status_code}"
            except httpx.HTTPError as e:
                self.last_error = type(e).__name__
            if attempt < len(self.backoff):
                await asyncio.sleep(self.backoff[attempt])
        self.failed += 1
        log.warning("webhook delivery to %s failed: %s", self.host, self.last_error)

    async def run(self) -> None:
        if self._queue is None:                      # a previous run() was cancelled; listen again
            self._queue = self.k.events.subscribe()
        queue = self._queue
        try:
            async with httpx.AsyncClient(transport=self.transport, timeout=10) as client:
                while True:
                    event = await queue.get()
                    kind = _kind(event)
                    if kind is None or kind not in self.events:
                        queue.task_done()
                        continue
                    self._inflight += 1
                    try:
                        await self._post(client, event)
                    finally:
                        self._inflight -= 1
                        queue.task_done()
        finally:
            self.k.events.unsubscribe(queue)
            self._queue = None

    async def drain(self, timeout: float = 5.0) -> None:
        """Tests and shutdown: wait until queued alerts are delivered (or gave up)."""
        loop = asyncio.get_running_loop()
        end = loop.time() + timeout
        while loop.time() < end:
            if (self._queue is None or self._queue.empty()) and self._inflight == 0:
                return
            await asyncio.sleep(0.01)
