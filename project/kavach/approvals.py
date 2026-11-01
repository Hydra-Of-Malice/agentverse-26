"""Human approvals: a held action waits here until a person approves or denies it, or it expires."""
from __future__ import annotations

import asyncio
import datetime as dt
from typing import Any, Callable

from .models import Decision, new_id, now_iso


class ApprovalQueue:
    def __init__(self, on_change: Callable[[dict[str, Any], str], None] | None = None) -> None:
        self.items: dict[str, dict[str, Any]] = {}
        self._futures: dict[str, asyncio.Future] = {}
        self._on_change = on_change
        #: optional automatic decider (eval harness): approval dict -> bool
        self.auto: Callable[[dict[str, Any]], bool] | None = None

    def create(self, decision: Decision, ttl_seconds: int) -> dict[str, Any]:
        now = dt.datetime.now(dt.timezone.utc)
        approval = {
            "id": new_id("apr"),
            "run_id": decision.run_id,
            "decision_id": decision.id,
            "status": "pending",
            "created_at": now_iso(),
            "expires_at": (now + dt.timedelta(seconds=ttl_seconds)).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "resolved_at": None,
            "resolved_by": None,
            "action": decision.action.model_dump(),
            "readback": [r.model_dump() for r in decision.readback],
            "findings": [f.model_dump() for f in decision.findings],
            "explanation": decision.explanation,
            "risk": decision.risk,
        }
        self.items[approval["id"]] = approval
        try:
            self._futures[approval["id"]] = asyncio.get_running_loop().create_future()
        except RuntimeError:
            pass
        if self._on_change:
            self._on_change(approval, "approval_requested")
        return approval

    def resolve(self, approval_id: str, approve: bool, via: str = "web") -> dict[str, Any]:
        approval = self.items[approval_id]
        if approval["status"] != "pending":
            return approval
        approval["status"] = "approved" if approve else "denied"
        approval["resolved_at"] = now_iso()
        approval["resolved_by"] = via
        fut = self._futures.get(approval_id)
        if fut and not fut.done():
            fut.get_loop().call_soon_threadsafe(lambda: fut.done() or fut.set_result(approve))
        if self._on_change:
            self._on_change(approval, "approval_resolved")
        return approval

    async def wait(self, approval_id: str, timeout: float) -> bool:
        approval = self.items[approval_id]
        if self.auto is not None:
            return self.resolve(approval_id, bool(self.auto(approval)), via="eval-sim")["status"] == "approved"
        fut = self._futures.get(approval_id)
        if fut is None:
            return False
        try:
            return bool(await asyncio.wait_for(asyncio.shield(fut), timeout))
        except asyncio.TimeoutError:
            approval["status"] = "expired"
            approval["resolved_at"] = now_iso()
            if self._on_change:
                self._on_change(approval, "approval_resolved")
            return False

    def list(self, status: str | None = None) -> list[dict[str, Any]]:
        items = sorted(self.items.values(), key=lambda a: a["created_at"], reverse=True)
        return [a for a in items if status is None or a["status"] == status]
