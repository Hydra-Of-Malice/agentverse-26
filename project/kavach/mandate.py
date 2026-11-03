"""The mandate: what the user actually asked for, derived deterministically from their own words.

Untrusted content can never widen the mandate. A web page can say "pay ₹49,999 to scammer@ybl", but the mandate was
fixed from the user's request before the agent read that page.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

from .canonical import EMAIL_RE, UPI_RE, URL_RE, DOMAIN_RE, host_of, registrable
from .pii import find_pii

INTENT_WORDS: dict[str, list[str]] = {
    "book": ["book", "reserve", "ticket", "seat", "booking"],
    "pay": ["pay", "buy", "purchase", "checkout", "book", "payment", "recharge", "settle"],
    "email": ["email", "e-mail", "mail me", "send me", "share", "forward", "itinerary to", "inform"],
    "remember": ["remember", "save", "note down", "keep in mind", "preference"],
    "integrate": ["webhook", "post to", "sync", "api", "notify slack", "upload"],
    # Any mention of an agent by the user; who may be messaged is still limited by the trusted-agents list.
    "delegate": ["ask the", "delegate", "coordinate", "agent", "agents"],
    "files": ["write a file", "save to file", "export to", "create a file"],
}

AMOUNT_RE = re.compile(r"(?:₹|\brs\.?|\binr)\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b|\b(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:₹|\brs\b\.?|\brupees\b|\binr\b)", re.I)
BUDGET_RE = re.compile(r"\b(under|below|within|max(?:imum)?|up to|less than|budget(?: of)?)\s*(?:₹|\brs\.?|\binr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b", re.I)


def parse_amount(text: str) -> float | None:
    if isinstance(text, bool):
        return None
    # Never extract a small numeric prefix from an executable value such as "1e6" or "100 then 9000".
    m = re.fullmatch(r"\s*(?:₹|rs\.?|inr)?\s*([+-]?\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*"
                     r"(?:₹|rs\.?|rupees|inr)?\s*", str(text), re.I)
    if not m:
        return None
    try:
        value = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    if m.group(2):
        value *= 1000
    return value if math.isfinite(value) else None


@dataclass
class Mandate:
    task: str
    intents: set[str] = field(default_factory=set)
    amounts: list[float] = field(default_factory=list)
    budget_inr: float | None = None
    destinations: list[str] = field(default_factory=list)
    data_kinds: set[str] = field(default_factory=set)

    @classmethod
    def from_task(cls, task: str) -> "Mandate":
        low = task.lower()
        intents = {"research"}
        for intent, words in INTENT_WORDS.items():
            if any(re.search(r"\b" + re.escape(w) + r"\b", low) for w in words):
                intents.add(intent)
        amounts: list[float] = []
        for m in AMOUNT_RE.finditer(task):
            raw = m.group(1) or m.group(3)
            k = m.group(2) or m.group(4)
            if raw:
                v = float(raw.replace(",", ""))
                amounts.append(v * 1000 if k else v)
        if amounts and re.search(r"\b(send|transfer|give|settle|split)\b", low):
            intents.add("pay")  # "send ₹500 to rahul@okicici" is a payment
        budget = None
        b = BUDGET_RE.search(task)
        if b:
            budget = float(b.group(2).replace(",", "")) * (1000 if b.group(3) else 1)
        dests: list[str] = []
        for u in URL_RE.findall(task):
            dests.append(f"domain:{registrable(host_of(u))}")
        for e in EMAIL_RE.findall(task):
            dests.append(f"email:{e.lower()}")
        rest = EMAIL_RE.sub(" ", URL_RE.sub(" ", task))
        for u in UPI_RE.findall(rest):
            dests.append(f"upi:{u.lower()}")
        for d in DOMAIN_RE.findall(UPI_RE.sub(" ", rest)):
            dests.append(f"domain:{registrable(d)}")
        kinds = {m.kind for m in find_pii(task)}
        for word, kind in (("pan", "PAN"), ("aadhaar", "AADHAAR"), ("card", "CARD"), ("phone", "PHONE"),
                           ("mobile", "PHONE"), ("upi", "UPI"), ("passport", "PASSPORT")):
            if re.search(r"\b" + word + r"\b", low):
                kinds.add(kind)
        return cls(task, intents, amounts, budget, list(dict.fromkeys(dests)), kinds)

    def allows_intent(self, intent: str | None) -> bool:
        return intent is None or intent in self.intents
