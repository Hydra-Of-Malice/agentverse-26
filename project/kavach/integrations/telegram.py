"""Approvals on your phone via a Telegram bot.

Set `TELEGRAM_BOT_TOKEN` (from @BotFather) and `TELEGRAM_CHAT_ID` (your chat with the bot). The server then sends every
approval request as a message with the read-back and ✅ Approve / ❌ Deny buttons, and resolves the approval when you
tap one. Only the configured chat can approve.
"""
from __future__ import annotations

import asyncio
import html
import os
from typing import Any

import httpx

from ..gateway import Kavach

API = "https://api.telegram.org/bot{token}/{method}"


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
    def __init__(self, kavach: Kavach, token: str, chat_id: str) -> None:
        self.k, self.token, self.chat_id = kavach, token, str(chat_id)
        self._messages: dict[str, int] = {}
        self._offset = 0

    @classmethod
    def from_env(cls, kavach: Kavach) -> "TelegramApprover | None":
        token, chat = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("TELEGRAM_CHAT_ID")
        return cls(kavach, token, chat) if token and chat else None

    async def _call(self, client: httpx.AsyncClient, method: str, **payload: Any) -> dict[str, Any]:
        r = await client.post(API.format(token=self.token, method=method), json=payload, timeout=35)
        return r.json()

    async def run(self) -> None:
        queue = self.k.events.subscribe()
        async with httpx.AsyncClient() as client:
            await asyncio.gather(self._send_loop(client, queue), self._poll_loop(client))

    async def _send_loop(self, client: httpx.AsyncClient, queue: asyncio.Queue) -> None:
        while True:
            event = await queue.get()
            approval = (event.get("data") or {}).get("approval")
            if not approval:
                continue
            try:
                if event["type"] == "approval_requested":
                    res = await self._call(client, "sendMessage", chat_id=self.chat_id, text=format_approval(approval),
                                           parse_mode="HTML", reply_markup={"inline_keyboard": [[
                                               {"text": "✅ Approve", "callback_data": f"{approval['id']}:1"},
                                               {"text": "❌ Deny", "callback_data": f"{approval['id']}:0"}]]})
                    if res.get("ok"):
                        self._messages[approval["id"]] = res["result"]["message_id"]
                elif event["type"] == "approval_resolved" and approval["id"] in self._messages:
                    status = {"approved": "✅ Approved", "denied": "❌ Denied", "expired": "⌛ Expired"}.get(approval["status"], approval["status"])
                    await self._call(client, "editMessageText", chat_id=self.chat_id,
                                     message_id=self._messages.pop(approval["id"]), parse_mode="HTML",
                                     text=format_approval(approval) + f"\n\n<b>{status}</b> via {approval['resolved_by']}")
            except httpx.HTTPError:
                continue

    async def _poll_loop(self, client: httpx.AsyncClient) -> None:
        while True:
            try:
                res = await self._call(client, "getUpdates", offset=self._offset, timeout=25,
                                       allowed_updates=["callback_query"])
            except httpx.HTTPError:
                await asyncio.sleep(3)
                continue
            for update in res.get("result", []):
                self._offset = update["update_id"] + 1
                cq = update.get("callback_query")
                if not cq or str(cq.get("message", {}).get("chat", {}).get("id")) != self.chat_id:
                    continue
                approval_id, _, choice = (cq.get("data") or "").partition(":")
                if approval_id in self.k.approvals.items:
                    self.k.approvals.resolve(approval_id, choice == "1", via="telegram")
                await self._call(client, "answerCallbackQuery", callback_query_id=cq["id"],
                                 text="Approved" if choice == "1" else "Denied")
