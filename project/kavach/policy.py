"""Policy file (YAML) → validated settings for the deterministic rule engine."""
from __future__ import annotations

from pathlib import Path
import re
from typing import Any, Literal

import yaml
from pydantic import BaseModel, Field, ValidationError, field_validator


class Principal(BaseModel):
    name: str = "User"
    email: str | None = None


class Defaults(BaseModel):
    unknown_tool: Literal["block", "approval"] = "block"
    unknown_destination: Literal["block", "approval"] = "approval"
    approval_ttl_seconds: int = Field(default=180, gt=0)


class Destinations(BaseModel):
    trusted: list[str] = Field(default_factory=list)
    known_brands: list[str] = Field(default_factory=list)


class DataRule(BaseModel):
    allowed: list[str] = Field(default_factory=list)


class Spend(BaseModel):
    currency: str = "INR"
    budget_per_run: float = Field(default=10000, ge=0, allow_inf_nan=False)
    max_per_txn: float = Field(default=5000, gt=0, allow_inf_nan=False)
    approval_over: float = Field(default=2000, ge=0, allow_inf_nan=False)
    allowed_merchants: list[str] = Field(default_factory=list)
    categories: list[str] = Field(default_factory=list)
    max_txn_per_run: int = Field(default=3, ge=0)
    price_tolerance: float = Field(default=0.15, ge=0, allow_inf_nan=False)


class ToolSpec(BaseModel):
    risk: Literal["low", "medium", "high"] = "low"
    deny: bool = False
    kind: Literal["read", "write", "payment", "egress", "memory_write", "memory_read", "agent_message",
                  "code", "config"] = "read"
    intent: str | None = None
    implicit_destination: str | None = None
    allow_recipients: list[str] = Field(default_factory=list)
    max_recipients: int = Field(default=5, gt=0)
    output_source: Literal["tool", "web", "memory", "agent"] = "tool"
    tokenize_output: bool = True
    requires_signature: bool = False


class Limits(BaseModel):
    max_calls_per_tool: int = Field(default=12, gt=0)
    max_same_action: int = Field(default=1, gt=0)


class Injection(BaseModel):
    scan_outputs: bool = True
    block_score: int = Field(default=3, gt=0)


class Policy(BaseModel):
    version: int = 1
    principal: Principal = Field(default_factory=Principal)
    defaults: Defaults = Field(default_factory=Defaults)
    destinations: Destinations = Field(default_factory=Destinations)
    data: dict[str, DataRule] = Field(default_factory=dict)
    spend: Spend = Field(default_factory=Spend)
    tools: dict[str, ToolSpec] = Field(default_factory=dict)
    limits: Limits = Field(default_factory=Limits)
    injection: Injection = Field(default_factory=Injection)
    code_exec_patterns: list[str] = Field(default_factory=list)
    protected_paths: list[str] = Field(default_factory=list)
    #: dotted key -> 1-based line in the YAML text this policy was loaded from (empty for programmatic policies)
    lines: dict[str, int] = Field(default_factory=dict, exclude=True, repr=False)

    def line_of(self, ref: str | None) -> int | None:
        """Line of a dotted policy key; falls back to the longest existing prefix (tools.pay.deny -> tools.pay)."""
        if not ref:
            return None
        parts = ref.split(".")
        while parts:
            line = self.lines.get(".".join(parts))
            if line is not None:
                return line
            parts.pop()
        return None

    @field_validator("code_exec_patterns")
    @classmethod
    def valid_code_patterns(cls, patterns: list[str]) -> list[str]:
        for pattern in patterns:
            try:
                re.compile(pattern, re.I)
            except re.error as error:
                raise ValueError(f"invalid code execution pattern: {error}") from error
        return patterns

    def expand(self, pattern: str) -> str:
        if self.principal.email:
            pattern = pattern.replace("$principal.email", self.principal.email)
        return pattern

    @property
    def trusted_destinations(self) -> list[str]:
        out = [self.expand(p) for p in self.destinations.trusted]
        if self.principal.email:
            out.append(f"email:{self.principal.email.lower()}")
        return out

    def data_allowed(self, kind: str) -> list[str]:
        rule = self.data.get(kind)
        return [self.expand(p) for p in rule.allowed] if rule else []

    def summary(self) -> dict[str, Any]:
        rules = len(self.tools) + len(self.data) + len(self.code_exec_patterns) + len(self.protected_paths) + 6
        return {"tools": len(self.tools), "rules": rules, "data_classes": sorted(self.data)}


def _line_index(text: str) -> dict[str, int]:
    """Dotted key -> 1-based line, from the YAML node graph (mapping keys only; list items cite their key)."""
    out: dict[str, int] = {}
    try:
        root = yaml.compose(text)
    except yaml.YAMLError:
        return out

    def walk(node: Any, prefix: str) -> None:
        if isinstance(node, yaml.MappingNode):
            for key_node, value_node in node.value:
                key = str(getattr(key_node, "value", ""))
                path = f"{prefix}.{key}" if prefix else key
                out.setdefault(path, key_node.start_mark.line + 1)
                walk(value_node, path)

    if root is not None:
        walk(root, "")
    return out


def load_policy(text: str) -> Policy:
    policy = Policy.model_validate(yaml.safe_load(text) or {})
    policy.lines = _line_index(text)
    return policy


def validate_policy(text: str) -> list[str]:
    try:
        load_policy(text)
        return []
    except yaml.YAMLError as e:
        return [f"YAML error: {e}"]
    except ValidationError as e:
        return [f"{'.'.join(str(p) for p in err['loc'])}: {err['msg']}" for err in e.errors()]


def load_policy_file(path: str | Path) -> Policy:
    return load_policy(Path(path).read_text(encoding="utf-8"))
