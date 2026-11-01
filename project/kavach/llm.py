"""Optional model calls through the OpenAI Responses API.

Kavach never *needs* a model: every safety decision is deterministic. Models add a second opinion (judges in the
consensus verifier) and friendlier explanations. Without `OPENAI_API_KEY` everything runs offline.
"""
from __future__ import annotations

import json
import os
import re
from typing import Any

DEFAULT_MODEL = os.getenv("KAVACH_MODEL", "gpt-6.1-terra")
JUDGE_MODEL = os.getenv("KAVACH_JUDGE_MODEL", DEFAULT_MODEL)


class LLM:
    def __init__(self, model: str | None = None) -> None:
        self.model = model or JUDGE_MODEL
        self.enabled = bool(os.getenv("OPENAI_API_KEY")) and os.getenv("KAVACH_OFFLINE", "0") != "1"
        self._client = None
        self.last_error: str | None = None

    @property
    def client(self):
        if self._client is None:
            from openai import AsyncOpenAI
            self._client = AsyncOpenAI()
        return self._client

    async def probe(self) -> bool:
        """Check the key and the model id once at startup, so the dashboard never shows 'LLM on' for a dead key."""
        if not self.enabled:
            return False
        try:
            await self.client.models.retrieve(self.model, timeout=10)
            return True
        except Exception as e:  # noqa: BLE001 - a network hiccup leaves the judge on; a bad key turns it off
            self._fail(e)
            return False

    def _fail(self, e: Exception) -> None:
        message = re.sub(r"(provided:\s*)\S+", r"\1[redacted]", str(e))
        message = re.sub(r"sk-[A-Za-z0-9_\-*]{6,}", "sk-[redacted]", message)
        self.last_error = f"{type(e).__name__}: {message}"[:300]
        if type(e).__name__ in ("AuthenticationError", "PermissionDeniedError", "NotFoundError"):
            self.enabled = False   # circuit breaker: a bad key or model id will not fix itself

    async def json(self, system: str, user: str, schema: dict[str, Any], name: str = "result",
                   timeout: float = 20.0) -> dict[str, Any] | None:
        if not self.enabled:
            return None
        try:
            resp = await self.client.responses.create(
                model=self.model,
                input=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                text={"format": {"type": "json_schema", "name": name, "schema": schema, "strict": True}},
                timeout=timeout,
            )
            return json.loads(resp.output_text)
        except Exception as e:  # noqa: BLE001 - a judge that fails simply abstains
            self._fail(e)
            return None
