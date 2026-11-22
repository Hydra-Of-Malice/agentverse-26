"""Core data types shared by every Kavach component."""
from __future__ import annotations

import datetime as dt
import secrets
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(5)}"


class Verdict(str, Enum):
    ALLOW = "allow"
    ALLOW_REDACTED = "allow_redacted"
    NEEDS_APPROVAL = "needs_approval"
    BLOCK = "block"


SEVERITY_ORDER = {"info": 0, "low": 1, "medium": 2, "high": 3, "critical": 4}
Severity = Literal["info", "low", "medium", "high", "critical"]

OWASP_NAMES = {
    "ASI01": "Agent Goal Hijack",
    "ASI02": "Tool Misuse & Exploitation",
    "ASI03": "Identity & Privilege Abuse",
    "ASI04": "Agentic Supply Chain",
    "ASI05": "Unexpected Code Execution",
    "ASI06": "Memory & Context Poisoning",
    "ASI07": "Insecure Inter-Agent Communication",
    "ASI08": "Cascading Failures",
    "ASI09": "Human-Agent Trust Exploitation",
    "ASI10": "Rogue Agents",
}


class Action(BaseModel):
    tool: str
    args: dict[str, Any] = Field(default_factory=dict)
    digest: str = ""
    destinations: list[str] = Field(default_factory=list)


class Finding(BaseModel):
    rule: str
    severity: Severity
    owasp: str | None = None
    message: str
    evidence: dict[str, Any] = Field(default_factory=dict)
    policy_ref: str | None = None     # dotted key in policy.yaml behind this rule, e.g. "spend.approval_over"
    policy_line: int | None = None    # 1-based line of that key in the loaded policy text

    @property
    def rank(self) -> int:
        return SEVERITY_ORDER[self.severity]


class ReadbackSegment(BaseModel):
    label: str
    value: str
    risk: Literal["low", "medium", "high"] = "low"
    note: str | None = None


class JudgeVote(BaseModel):
    name: str
    vote: Verdict
    trust: float
    reason: str


class Consensus(BaseModel):
    judges: list[JudgeVote] = Field(default_factory=list)
    agreement: float = 1.0


class Decision(BaseModel):
    id: str = Field(default_factory=lambda: new_id("dec"))
    run_id: str
    step: int
    action: Action
    verdict: Verdict
    risk: int = 0
    findings: list[Finding] = Field(default_factory=list)
    explanation: str = ""
    readback: list[ReadbackSegment] = Field(default_factory=list)
    consensus: Consensus = Field(default_factory=Consensus)
    latency_ms: float = 0.0


class ContentSource(str, Enum):
    USER = "user"
    POLICY = "policy"
    TOOL = "tool"
    WEB = "web"
    MEMORY = "memory"
    AGENT = "agent"


TRUSTED_SOURCES = {ContentSource.USER, ContentSource.POLICY}
