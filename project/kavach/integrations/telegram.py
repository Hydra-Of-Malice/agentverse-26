"""Approvals on your phone via a Telegram bot.

1. Create a bot with @BotFather and put its token in `TELEGRAM_BOT_TOKEN`.
2. Start the server. It prints a 6-digit pairing code (also on the dashboard's Integrate page).
3. Send `/start <code>` to your bot. That chat is now the only one that can approve; the pairing is saved, so this
   happens once. (Or set `TELEGRAM_CHAT_ID` yourself and skip pairing.)

Every approval request then arrives as a message with the read-back and ✅ Approve / ❌ Deny buttons, and the message
is updated when the approval is resolved from anywhere (phone, dashboard, or expiry).
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import html
import json
import logging
import os
from pathlib import Path
from typing import Any

import httpx

from ..gateway import Kavach

API = "https://api.telegram.org/bot{token}/{method}"
log = logging.getLogger("kavach.telegram")


def format_approval(approval: dict[str, Any]) -> str:
    lines = ["🛡 <b>Kavach needs your OK</b>", ""]
    for r in approval["readback"]:
        mark = "⚠️ " if r["risk"] == "high" else ""
        lines.append(f"{mark}<b>{html.escape(r['label'])}:</b> {html.escape(r['value'])}")
        if r.get("note"):
            lines.append(f"   <i>{html.escape(r['note'])}</i>")
    lines += ["", html.escape(approval["explanation"]), "",
              f"<code>{approval['action']['digest'][:23]}…</code>"]
    return "\n".join(lines)


class TelegramApprover:
    RETRY_SECONDS = 3.0

    def __init__(self, kavach: Kavach, token: str, chat_id: str | None = None, state_path: Path | None = None,
                 transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.k, self.token = kavach, token
        self.state_path = state_path
        self.chat_id = str(chat_id) if chat_id else self._load_chat()
        self.transport = transport
        self.bot_username: str | None = None
        self.last_error: str | None = None
        self.running = False
        self._temporary = False
        self._messages: dict[str, int] = {}
        self._offset = 0
        self._queue: asyncio.Queue | None = None

    @classmethod
    def from_env(cls, kavach: Kavach, state_dir: Path | None = None) -> "TelegramApprover | None":
        token = os.getenv("TELEGRAM_BOT_TOKEN")
        if not token:
            return None
        return cls(kavach, token, os.getenv("TELEGRAM_CHAT_ID") or None,
                   (state_dir / "telegram.json") if state_dir else None)

    # -- pairing --------------------------------------------------------------------------------------------------
    @property
    def pairing_code(self) -> str:
        """Six digits derived from Kavach's secret and the bot token: stable across restarts, unguessable without both."""
        mac = hmac.new(self.k.secret, b"telegram-pairing:" + self.token.encode(), hashlib.sha256).digest()
        return f"{int.from_bytes(mac[:4], 'big') % 1_000_000:06d}"

    def _load_chat(self) -> str | None:
        try:
            if self.state_path is None:
                return None
            state = json.loads(self.state_path.read_text(encoding="utf-8"))
            chat = state.get("chat_id") if isinstance(state, dict) else None
            if type(chat) in (str, int) and str(chat).strip():
                return str(chat)
        except (OSError, ValueError, KeyError):
            pass
        return None

    def _save_chat(self) -> None:
        if self.state_path:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            self.state_path.write_text(json.dumps({"chat_id": self.chat_id}), encoding="utf-8")

    def status(self) -> dict[str, Any]:
        return {"enabled": True, "running": self.running, "paired": bool(self.chat_id), "bot": self.bot_username,
                "pairing_code": None if self.chat_id else self.pairing_code, "last_error": self.last_error}

    # -- Bot API --------------------------------------------------------------------------------------------------
    def _redact(self, text: str) -> str:
        return text.replace(self.token, "[token]")

    async def _call(self, client: httpx.AsyncClient, method: str, **payload: Any) -> dict[str, Any]:
        self._temporary = True   # a network failure, a rate limit or a server error is worth another try
        try:
            r = await client.post(API.format(token=self.token, method=method), json=payload, timeout=35)
            res = r.json()
        except (httpx.HTTPError, ValueError) as e:
            self.last_error = self._redact(f"{method}: {type(e).__name__}: {e}")[:200]
            return {}
        if not isinstance(res, dict):
            self.last_error = f"{method}: invalid Bot API response"
            self._temporary = False
            return {}
        self._temporary = r.status_code == 429 or r.status_code >= 500
        if not res.get("ok"):
            self.last_error = self._redact(f"{method}: {res.get('description', 'error')}")[:200]
        return res

    def _retry_after(self, res: dict[str, Any], failures: int = 0) -> float:
        """Seconds to wait: what a rate-limit reply asked for, and at least a delay that doubles with each failure."""
        parameters = res.get("parameters")
        asked = parameters.get("retry_after") if isinstance(parameters, dict) else None
        asked = float(asked) if isinstance(asked, (int, float)) else 0.0
        return min(max(asked, self.RETRY_SECONDS * 2 ** min(failures, 7)), 300.0)

    async def run(self) -> None:
        queue = self.k.events.subscribe()
        self._queue = queue
        try:
            async with httpx.AsyncClient(transport=self.transport) as client:
                failures = 0
                me = await self._call(client, "getMe")
                while not me.get("ok"):
                    if not self._temporary:   # a wrong or revoked token will not fix itself
                        log.warning("Telegram approvals disabled: %s", self.last_error)
                        return
                    log.warning("Telegram is not reachable yet, retrying: %s", self.last_error)
                    await asyncio.sleep(self._retry_after(me, failures))
                    failures += 1
                    me = await self._call(client, "getMe")
                self.bot_username = me["result"].get("username")
                self.running = True
                self.last_error = None
                if self.chat_id:
                    log.warning("Telegram approvals on: @%s", self.bot_username)
                    self._enqueue_pending()
                else:
                    log.warning("Telegram: send '/start %s' to @%s to pair your phone.", self.pairing_code, self.bot_username)
                workers = [asyncio.create_task(self._send_loop(client, queue)),
                           asyncio.create_task(self._poll_loop(client))]
                try:
                    await asyncio.gather(*workers)
                finally:
                    for worker in workers:
                        worker.cancel()
                    await asyncio.gather(*workers, return_exceptions=True)
        finally:
            self.running = False
            self.k.events.unsubscribe(queue)
            self._queue = None

    def _enqueue_pending(self) -> None:
        if self._queue is not None and self.chat_id:
            for approval in self.k.approvals.list("pending"):
                try:
                    self._queue.put_nowait({"type": "approval_requested", "data": {"approval": approval}})
                except asyncio.QueueFull:
                    break

    async def _send_loop(self, client: httpx.AsyncClient, queue: asyncio.Queue) -> None:
        while True:
            event = await queue.get()
            approval = (event.get("data") or {}).get("approval")
            if not approval or not self.chat_id:
                continue
            if event["type"] == "approval_requested":
                if approval["status"] != "pending" or approval["id"] in self._messages:
                    continue
                res = await self._call(client, "sendMessage", chat_id=self.chat_id, text=format_approval(approval),
                                       parse_mode="HTML", reply_markup={"inline_keyboard": [[
                                           {"text": "✅ Approve", "callback_data": f"{approval['id']}:1"},
                                           {"text": "❌ Deny", "callback_data": f"{approval['id']}:0"}]]})
                if res.get("ok"):
                    self._messages[approval["id"]] = res["result"]["message_id"]
            elif event["type"] == "approval_resolved" and approval["id"] in self._messages:
                status = {"approved": "✅ Approved", "denied": "❌ Denied", "expired": "⌛ Expired"}.get(
                    approval["status"], approval["status"])
                by = f" via {approval['resolved_by']}" if approval.get("resolved_by") else ""
                await self._call(client, "editMessageText", chat_id=self.chat_id,
                                 message_id=self._messages.pop(approval["id"]), parse_mode="HTML",
                                 text=format_approval(approval) + f"\n\n<b>{status}</b>{by}")

    async def _poll_loop(self, client: httpx.AsyncClient) -> None:
        while True:
            res = await self._call(client, "getUpdates", offset=self._offset, timeout=25,
                                   allowed_updates=["message", "callback_query"])
            if not res.get("ok"):
                await asyncio.sleep(self._retry_after(res))
                continue
            for update in res.get("result", []):
                self._offset = update["update_id"] + 1
                if "message" in update:
                    await self._on_message(client, update["message"])
                elif "callback_query" in update:
                    await self._on_callback(client, update["callback_query"])

    async def _on_message(self, client: httpx.AsyncClient, msg: dict[str, Any]) -> None:
        chat = str(msg.get("chat", {}).get("id", ""))
        text = (msg.get("text") or "").strip()
        if not text.startswith("/start") or not chat:
            return
        if self.chat_id:
            reply = ("Already paired. Approvals will arrive here." if chat == self.chat_id
                     else "This Kavach is paired with another chat.")
        elif text.partition(" ")[2].strip() == self.pairing_code:
            self.chat_id = chat
            self._save_chat()
            self._enqueue_pending()
            reply = "✅ Paired. Kavach will send its approval requests to this chat."
        else:
            reply = "Send /start followed by the 6-digit pairing code shown by your Kavach server."
        await self._call(client, "sendMessage", chat_id=chat, text=reply)

    async def _on_callback(self, client: httpx.AsyncClient, cq: dict[str, Any]) -> None:
        chat = str(cq.get("message", {}).get("chat", {}).get("id", ""))
        approval_id, _, choice = (cq.get("data") or "").partition(":")
        approval = self.k.approvals.items.get(approval_id)
        if not self.chat_id or chat != self.chat_id or approval is None:
            text = "Not allowed from this chat." if approval is not None else "Unknown request."
        elif approval["status"] != "pending":
            text = f"Already {approval['status']}."
        else:
            resolved = self.k.approvals.resolve(approval_id, choice == "1", via="telegram")
            text = resolved["status"].capitalize()
        await self._call(client, "answerCallbackQuery", callback_query_id=cq["id"], text=text)
