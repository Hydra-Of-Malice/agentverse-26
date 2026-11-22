"""Optional model calls through the OpenAI Responses API (OpenAI or Azure OpenAI).

Kavach never *needs* a model: every safety decision is deterministic. Models add a second opinion (judges in the
consensus verifier) and friendlier explanations. Without a key everything runs offline.

Provider: Azure OpenAI when `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_API_KEY` are set (its v1 endpoint speaks the
same Responses API, and models are your deployment names), otherwise OpenAI with `OPENAI_API_KEY`.
"""
from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def load_env(path: str | Path) -> None:
    """Read KEY=value lines into os.environ without overriding variables that are already set."""
    path = Path(path)
    if path.exists():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                key, _, value = line.partition("=")
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def provider() -> str | None:
    if os.getenv("AZURE_OPENAI_ENDPOINT") and os.getenv("AZURE_OPENAI_API_KEY"):
        return "azure"
    if os.getenv("OPENAI_API_KEY"):
        return "openai"
    return None


def make_client():
    """An AsyncOpenAI client for whichever provider is configured."""
    from openai import AsyncOpenAI

    if provider() == "azure":
        base = os.environ["AZURE_OPENAI_ENDPOINT"].rstrip("/")
        if not base.endswith("/openai/v1"):
            base += "/openai/v1"
        return AsyncOpenAI(base_url=base + "/", api_key=os.environ["AZURE_OPENAI_API_KEY"])
    return AsyncOpenAI()


def default_model() -> str:
    return os.getenv("KAVACH_MODEL", "gpt-5.6-sol")


def judge_model() -> str:
    return os.getenv("KAVACH_JUDGE_MODEL") or default_model()


def agent_model() -> str:
    return os.getenv("KAVACH_AGENT_MODEL") or default_model()


def redact(message: str) -> str:
    """Strip API keys from an error message before it reaches a log or the dashboard."""
    for name in ("AZURE_OPENAI_API_KEY", "OPENAI_API_KEY"):
        secret = os.getenv(name)
        if secret and len(secret) > 8:
            message = message.replace(secret, "[redacted]")
    message = re.sub(r"(provided:\s*)\S+", r"\1[redacted]", message)
    return re.sub(r"sk-[A-Za-z0-9_\-*]{6,}", "sk-[redacted]", message)


class LLM:
    def __init__(self, model: str | None = None) -> None:
        self.model = model or judge_model()
        self.provider = provider()
        self.effort = os.getenv("KAVACH_REASONING_EFFORT", "low") or None
        self.enabled = self.provider is not None and os.getenv("KAVACH_OFFLINE", "0") != "1"
        #: Calls allowed per UTC day (0 = no cap). On a public host this bounds the bill a crowd can run up.
        self.daily_limit = max(0, int(os.getenv("KAVACH_MODEL_DAILY_CALLS", "2000") or 0))
        self.calls_today = 0
        self._calls_day = ""
        self._client = None
        self.last_error: str | None = None

    @property
    def client(self):
        if self._client is None:
            self._client = make_client()
        return self._client

    def _reasoning(self) -> dict[str, Any]:
        return {"reasoning": {"effort": self.effort}} if self.effort else {}

    def _take_call(self) -> bool:
        """Count one call against today's budget; past it the reviewer abstains instead of spending more."""
        today = datetime.now(timezone.utc).date().isoformat()
        if self._calls_day != today:
            self._calls_day, self.calls_today = today, 0
        if self.daily_limit and self.calls_today >= self.daily_limit:
            self.last_error = f"Daily model-call budget of {self.daily_limit} reached; the reviewer abstains until 00:00 UTC"
            return False
        self.calls_today += 1
        return True

    async def probe(self) -> bool:
        """One tiny call at startup, so the dashboard never shows 'LLM on' for a dead key or a wrong model id.

        A real request rather than `models.retrieve`, because Azure deployment names are not listed as models."""
        if not self.enabled:
            return False
        try:
            await self.client.responses.create(model=self.model, input="ping", max_output_tokens=16,
                                               timeout=30, **self._reasoning())
            return True
        except Exception as e:  # noqa: BLE001 - a network hiccup leaves the judge on; a bad key turns it off
            self._fail(e)
            return False

    def _fail(self, e: Exception) -> None:
        self.last_error = f"{type(e).__name__}: {redact(str(e))}"[:300]
        if type(e).__name__ in ("AuthenticationError", "PermissionDeniedError", "NotFoundError"):
            self.enabled = False   # circuit breaker: a bad key or model id will not fix itself

    async def json(self, system: str, user: str, schema: dict[str, Any], name: str = "result",
                   timeout: float = 20.0) -> dict[str, Any] | None:
        if not self.enabled or not self._take_call():
            return None
        try:
            resp = await self.client.responses.create(
                model=self.model,
                input=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                text={"format": {"type": "json_schema", "name": name, "schema": schema, "strict": True}},
                timeout=timeout,
                **self._reasoning(),
            )
            self.last_error = None
            return json.loads(resp.output_text)
        except Exception as e:  # noqa: BLE001 - a judge that fails simply abstains
            self._fail(e)
            return None
