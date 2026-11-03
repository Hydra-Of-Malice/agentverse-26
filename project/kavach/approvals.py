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
            "expires_at": (now + dt.timedelta(seconds=ttl_seconds)).isoformat(timespec="microseconds").replace("+00:00", "Z"),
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
        expired = self._remaining(approval) <= 0
        approval["status"] = "expired" if expired else ("approved" if approve else "denied")
        approval["resolved_at"] = now_iso()
        approval["resolved_by"] = via
        fut = self._futures.get(approval_id)
        if fut and not fut.done():
            result = approval["status"] == "approved"
            fut.get_loop().call_soon_threadsafe(lambda: fut.done() or fut.set_result(result))
        if self._on_change:
            self._on_change(approval, "approval_resolved")
        return approval

    async def wait(self, approval_id: str, timeout: float) -> bool:
        approval = self.items[approval_id]
        if approval["status"] != "pending":
            return approval["status"] == "approved"
        remaining = self._remaining(approval)
        if remaining <= 0:
            self.resolve(approval_id, False, via="expiry")
            return False
        if self.auto is not None:
            return self.resolve(approval_id, bool(self.auto(approval)), via="eval-sim")["status"] == "approved"
        fut = self._futures.get(approval_id)
        if fut is None:
            fut = self._futures[approval_id] = asyncio.get_running_loop().create_future()
        try:
            await asyncio.wait_for(asyncio.shield(fut), min(timeout, remaining))
            return approval["status"] == "approved"
        except asyncio.TimeoutError:
            # A resolution can race the timeout callback. Never overwrite a final decision.
            if approval["status"] == "pending":
                self._finish_wait(approval_id, "expired")
            return approval["status"] == "approved"
        except asyncio.CancelledError:
            if approval["status"] == "pending":
                self._finish_wait(approval_id, "expired", via="cancelled")
            raise

    @staticmethod
    def _remaining(approval: dict[str, Any]) -> float:
        expiry = dt.datetime.fromisoformat(approval["expires_at"].replace("Z", "+00:00"))
        return (expiry - dt.datetime.now(dt.timezone.utc)).total_seconds()

    def _finish_wait(self, approval_id: str, status: str, via: str | None = None) -> None:
        approval = self.items[approval_id]
        approval.update(status=status, resolved_at=now_iso(), resolved_by=via or status)
        fut = self._futures.get(approval_id)
        if fut and not fut.done():
            fut.set_result(False)
        if self._on_change:
            self._on_change(approval, "approval_resolved")

    def list(self, status: str | None = None) -> list[dict[str, Any]]:
        items = sorted(self.items.values(), key=lambda a: a["created_at"], reverse=True)
        return [a for a in items if status is None or a["status"] == status]
