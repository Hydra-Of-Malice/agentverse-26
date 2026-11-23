"""Optional model calls: Claude (Anthropic Messages API), or OpenAI / Azure OpenAI (Responses API).

Kavach never *needs* a model: every safety decision is deterministic. Models add a second opinion (judges in the
consensus verifier) and friendlier explanations. Without a key everything runs offline.

Provider: Claude when `ANTHROPIC_API_KEY` is set, otherwise Azure OpenAI when `AZURE_OPENAI_ENDPOINT` and
`AZURE_OPENAI_API_KEY` are set (its v1 endpoint speaks the same Responses API, and models are your deployment names),
otherwise OpenAI with `OPENAI_API_KEY`. `KAVACH_PROVIDER` (anthropic, azure or openai) picks one explicitly.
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


def _azure_configured() -> bool:
    return bool(os.getenv("AZURE_OPENAI_ENDPOINT") and os.getenv("AZURE_OPENAI_API_KEY"))


def provider() -> str | None:
    configured = {"anthropic": bool(os.getenv("ANTHROPIC_API_KEY")), "azure": _azure_configured(),
                  "openai": bool(os.getenv("OPENAI_API_KEY"))}
    chosen = os.getenv("KAVACH_PROVIDER", "").strip().lower()
    if chosen:
        return chosen if configured.get(chosen) else None
    return next((name for name, ready in configured.items() if ready), None)


def live_mode(name: str | None) -> str | None:
    """The agent mode a provider drives: `claude` runs on the Messages API, `openai` on the Agents SDK."""
    return {"anthropic": "claude", "azure": "openai", "openai": "openai"}.get(name or "")


def make_client():
    """An AsyncOpenAI client for Azure OpenAI or OpenAI, whichever is configured."""
    from openai import AsyncOpenAI

    if _azure_configured() and os.getenv("KAVACH_PROVIDER", "").strip().lower() != "openai":
        base = os.environ["AZURE_OPENAI_ENDPOINT"].rstrip("/")
        if not base.endswith("/openai/v1"):
            base += "/openai/v1"
        return AsyncOpenAI(base_url=base + "/", api_key=os.environ["AZURE_OPENAI_API_KEY"])
    return AsyncOpenAI()


def make_claude_client():
    """An AsyncAnthropic client; the SDK reads `ANTHROPIC_API_KEY`."""
    from anthropic import AsyncAnthropic

    return AsyncAnthropic()


def default_model(mode: str | None = None) -> str:
    """The model for an agent mode (`claude` or `openai`); without one, for the configured provider."""
    mode = mode or live_mode(provider())
    return os.getenv("KAVACH_MODEL") or ("claude-haiku-5-5" if mode == "claude" else "gpt-5.6-sol")


def judge_model() -> str:
    return os.getenv("KAVACH_JUDGE_MODEL") or default_model()


def agent_model(mode: str | None = None) -> str:
    return os.getenv("KAVACH_AGENT_MODEL") or default_model(mode)


def reasoning_effort() -> str | None:
    return os.getenv("KAVACH_REASONING_EFFORT", "low") or None


def claude_options(model: str, effort: str | None = None, schema: dict[str, Any] | None = None) -> dict[str, Any]:
    """Request options that depend on the Claude model: effort, JSON output and the server-side refusal fallback."""
    output: dict[str, Any] = {}
    if effort in ("low", "medium", "high", "xhigh", "max") and not model.startswith("claude-haiku-4"):
        output["effort"] = effort
    if schema is not None:
        output["format"] = {"type": "json_schema", "schema": schema}
    options: dict[str, Any] = {"output_config": output} if output else {}
    # Attack text is this product's normal input, so a safety classifier may decline it. These models can hand a
    # declined request to the fallback Anthropic recommends inside the same call; others reject the parameter.
    if model.startswith(("claude-fable-5", "claude-opus-5", "claude-sonnet-5-5")):
        options |= {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
    return options


CACHE = {"type": "ephemeral"}   # five minutes, refreshed by every read: shorter than that between turns of a run

#: Claude tokens since the server started. `cache_read` growing is the only proof that prompt caching works.
claude_tokens = {"input": 0, "cache_read": 0, "cache_write": 0, "output": 0}


def cached_system(text: str) -> list[dict[str, Any]]:
    """A system prompt with a cache breakpoint after it, so tools and instructions are billed once, then read."""
    return [{"type": "text", "text": text, "cache_control": CACHE}]


def count_claude_tokens(resp: Any) -> None:
    usage = resp.usage
    for name, value in (("input", usage.input_tokens), ("cache_read", usage.cache_read_input_tokens),
                        ("cache_write", usage.cache_creation_input_tokens), ("output", usage.output_tokens)):
        claude_tokens[name] += value or 0


def claude_text(resp: Any) -> str:
    """The text of a finished Claude reply. A refusal or a cut-off reply is an error, never a partial answer."""
    if resp.stop_reason in ("refusal", "max_tokens"):
        raise RuntimeError(f"Claude stopped early ({resp.stop_reason})")
    return "".join(block.text for block in resp.content if block.type == "text")


def redact(message: str) -> str:
    """Strip API keys from an error message before it reaches a log or the dashboard."""
    for name in ("ANTHROPIC_API_KEY", "AZURE_OPENAI_API_KEY", "OPENAI_API_KEY"):
        secret = os.getenv(name)
        if secret and len(secret) > 8:
            message = message.replace(secret, "[redacted]")
    message = re.sub(r"(provided:\s*)\S+", r"\1[redacted]", message)
    return re.sub(r"sk-[A-Za-z0-9_\-*]{6,}", "sk-[redacted]", message)


class LLM:
    def __init__(self, model: str | None = None) -> None:
        self.model = model or judge_model()
        self.provider = provider()
        self.effort = reasoning_effort()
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
            self._client = make_claude_client() if self.provider == "anthropic" else make_client()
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
            if self.provider == "anthropic":
                await self.client.beta.messages.create(model=self.model, max_tokens=16, timeout=30,
                                                       messages=[{"role": "user", "content": "ping"}],
                                                       **claude_options(self.model, self.effort))
            else:
                await self.client.responses.create(model=self.model, input="ping", max_output_tokens=16,
                                                   timeout=30, **self._reasoning())
            return True
        except Exception as e:  # noqa: BLE001 - a network hiccup leaves the judge on; a bad key turns it off
            self._fail(e)
            return False

    def _fail(self, e: Exception) -> None:
        self.last_error = f"{type(e).__name__}: {redact(str(e))}"[:300]
        unpaid = getattr(e, "status_code", None) == 402 or "credit balance" in str(e).lower()
        if unpaid or type(e).__name__ in ("AuthenticationError", "PermissionDeniedError", "NotFoundError"):
            self.enabled = False   # circuit breaker: a bad key, model id or empty balance will not fix itself

    async def json(self, system: str, user: str, schema: dict[str, Any], name: str = "result",
                   timeout: float = 20.0) -> dict[str, Any] | None:
        if not self.enabled or not self._take_call():
            return None
        try:
            if self.provider == "anthropic":
                resp = await self.client.beta.messages.create(
                    model=self.model, max_tokens=4096, system=cached_system(system), timeout=timeout,
                    messages=[{"role": "user", "content": user}],
                    **claude_options(self.model, self.effort, schema),
                )
                count_claude_tokens(resp)
                text = claude_text(resp)
            else:
                resp = await self.client.responses.create(
                    model=self.model,
                    input=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                    text={"format": {"type": "json_schema", "name": name, "schema": schema, "strict": True}},
                    timeout=timeout,
                    **self._reasoning(),
                )
                text = resp.output_text
            self.last_error = None
            return json.loads(text)
        except Exception as e:  # noqa: BLE001 - a judge that fails simply abstains
            self._fail(e)
            return None
