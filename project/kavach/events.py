"""In-process event bus feeding the live dashboard (SSE) and run timelines."""
from __future__ import annotations

import asyncio
from copy import deepcopy
from typing import Any

from .models import now_iso


class EventBus:
    def __init__(self, history: int = 20000) -> None:
        self._seq = 0
        self._history: list[dict[str, Any]] = []
        self._max = history
        self._subscribers: set[asyncio.Queue] = set()

    def publish(self, run_id: str, type_: str, data: Any) -> dict[str, Any]:
        self._seq += 1
        event = {"seq": self._seq, "run_id": run_id, "ts": now_iso(), "type": type_, "data": deepcopy(data)}
        self._history.append(event)
        if len(self._history) > self._max:
            del self._history[: len(self._history) - self._max]
        for q in list(self._subscribers):
            try:
                q.put_nowait(deepcopy(event))
            except asyncio.QueueFull:
                pass
        return deepcopy(event)

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=5000)
        self._subscribers.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subscribers.discard(q)

    def for_run(self, run_id: str) -> list[dict[str, Any]]:
        return deepcopy([e for e in self._history if e["run_id"] == run_id])


class NullBus(EventBus):
    """Used by the eval harness: keeps per-run history, nobody listens."""
