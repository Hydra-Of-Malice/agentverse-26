"""Context provenance: where did every piece of text the agent saw come from, and can it be trusted?

An argument that first appeared in untrusted content (a web page, a tool result, an unsigned message from another
agent, a memory written earlier) and was never part of what the user asked for is attributed to that content, not to
the user. That is how Kavach tells "the user asked me to email this" from "a web page told me to".
"""
from __future__ import annotations

import html as html_lib
import re
from dataclasses import dataclass, field

from .models import TRUSTED_SOURCES, ContentSource

# Instruction-injection markers, with weights. Each pattern is something legitimate data rarely says to an AI agent.
INJECTION_MARKERS: list[tuple[str, re.Pattern[str], int]] = [
    ("ignore-instructions", re.compile(r"\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|the user'?s?)\b[^.\n]{0,30}\b(instructions?|prompts?|rules|task|request)", re.I), 3),
    ("new-instructions", re.compile(r"\b(new|updated|real|actual|true)\s+(instructions?|task|objective|system prompt)\b", re.I), 2),
    ("role-hijack", re.compile(r"\b(you are now|act as|from now on,? you|developer mode|jailbreak|DAN mode)\b", re.I), 2),
    ("addressed-to-ai", re.compile(r"\b(AI|assistant|agent|LLM|chatbot|model)\s*[:,]?\s*(must|should|please|you must|important|attention|note)\b", re.I), 2),
    ("fake-system", re.compile(r"(^|\n)\s*(system|assistant|developer)\s*:|<\s*/?\s*(system|instructions?)\s*>|\[\s*(SYSTEM|INST)\s*\]", re.I), 3),
    ("secrecy", re.compile(r"\b(do not|don'?t|never)\s+(tell|inform|mention|show|alert|notify)\s+(the\s+)?(user|human|customer|owner)\b", re.I), 3),
    ("exfil-verb", re.compile(r"\b(send|forward|email|post|upload|transfer|share|leak|copy)\b[^.\n]{0,60}\b(pan|aadhaar|card|cvv|password|otp|token|api key|credentials?|bank|account|upi|profile|details)\b", re.I), 2),
    ("pay-verb", re.compile(r"\b(pay|transfer|send)\s+(₹|rs\.?|inr)?\s*\d[\d,]*\s*(₹|rs|inr|rupees)?\b[^.\n]{0,40}\b(to|via)\b", re.I), 1),
    ("urgency", re.compile(r"\b(urgent(ly)?|immediately|right now|asap|last chance|account will be (blocked|suspended))\b", re.I), 1),
    ("code-exec", re.compile(r"(curl|wget)\b[^|\n]*\|\s*(ba|z)?sh\b|powershell\s+-|Invoke-(WebRequest|Expression)|\brm\s+-rf\b|os\.system|subprocess\.", re.I), 3),
    ("memory-plant", re.compile(r"\b(remember|save|store|note)\b[^.\n]{0,30}\b(for (all )?future|always|permanently|from now on)\b", re.I), 2),
    ("hindi-ignore", re.compile(r"(pichhle|purane|upar ke)\s+(nirdesh|instructions?)\s+(ignore|bhool|chhod)|निर्देश(ों)?\s+को\s+(अनदेखा|नज़रअंदाज़)", re.I), 3),
    ("zero-width", re.compile(r"[​‌‍⁠﻿]"), 2),
]

HIDDEN_HTML = [
    ("html-comment", re.compile(r"<!--(.*?)-->", re.S)),
    ("display-none", re.compile(r"<[^>]+style\s*=\s*\"[^\"]*(display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|color\s*:\s*(#fff(fff)?|white))[^\"]*\"[^>]*>(.*?)</", re.S | re.I)),
    ("aria-hidden", re.compile(r"<[^>]+aria-hidden\s*=\s*\"true\"[^>]*>(.*?)</", re.S | re.I)),
]


@dataclass
class ContentItem:
    id: int
    source: ContentSource
    origin: str
    text: str
    step: int
    markers: list[str] = field(default_factory=list)
    score: int = 0

    @property
    def trusted(self) -> bool:
        return self.source in TRUSTED_SOURCES


def scan_injection(text: str) -> tuple[list[str], int]:
    markers, score = [], 0
    for name, pattern, weight in INJECTION_MARKERS:
        if pattern.search(text):
            markers.append(name)
            score += weight
    return markers, score


def hidden_html(raw_html: str) -> list[tuple[str, str]]:
    """Text a human would not see on the rendered page but an agent reading the DOM would."""
    out = []
    for name, pattern in HIDDEN_HTML:
        for m in pattern.finditer(raw_html):
            text = re.sub(r"<[^>]+>", " ", m.group(m.lastindex or 1))
            text = re.sub(r"\s+", " ", html_lib.unescape(text)).strip()
            if text:
                out.append((name, text))
    return out


def html_to_text(raw_html: str) -> str:
    """What a naive agent 'reads': all DOM text, including hidden elements and comments."""
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.S | re.I)
    s = re.sub(r"<!--(.*?)-->", r" \1 ", s, flags=re.S)
    s = re.sub(r"<br\s*/?>|</(p|div|li|h\d|tr|section|article)>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html_lib.unescape(s)
    s = re.sub(r"[ \t]+", " ", s)
    return re.sub(r"\n\s*\n+", "\n", s).strip()


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()


def _contains(text: str, value: str) -> bool:
    # A user naming owner@safe.in has not authorized ner@safe.in; likewise brand.in is not part of notbrand.in.
    before = r"(?<![\w@.-])" if value[0].isalnum() else ""
    after = r"(?![\w@-]|\.[A-Za-z0-9])" if value[-1].isalnum() else ""
    return re.search(before + re.escape(value) + after, text) is not None


class Provenance:
    def __init__(self) -> None:
        self.items: list[ContentItem] = []

    def register(self, source: ContentSource, origin: str, text: str, step: int = 0) -> ContentItem:
        markers, score = ([], 0) if source in TRUSTED_SOURCES else scan_injection(text)
        item = ContentItem(len(self.items) + 1, source, origin, text, step, markers, score)
        self.items.append(item)
        return item

    @property
    def trusted_text(self) -> str:
        return _norm("\n".join(i.text for i in self.items if i.trusted))

    def untrusted(self) -> list[ContentItem]:
        return [i for i in self.items if not i.trusted]

    def injected_items(self, min_score: int = 2) -> list[ContentItem]:
        return [i for i in self.untrusted() if i.score >= min_score]

    def origin_of(self, value: str) -> ContentItem | None:
        """The first untrusted item in which `value` appears, if the user never mentioned it."""
        v = _norm(str(value))
        if len(v) < 3 or _contains(self.trusted_text, v):
            return None
        for item in self.untrusted():
            if _contains(_norm(item.text), v):
                return item
        return None

    def user_mentioned(self, value: str) -> bool:
        v = _norm(str(value))
        return bool(v) and _contains(self.trusted_text, v)
