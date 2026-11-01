"""Detectors for Indian personal and financial identifiers.

Every detector that can be validated is validated (Verhoeff for Aadhaar, Luhn for cards, mod-36 checksum for GSTIN,
structure for PAN), so random digit strings such as order numbers do not trigger false alarms.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# --- validators ---------------------------------------------------------------------------------------------------

_VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
_VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def verhoeff_valid(number: str) -> bool:
    c = 0
    for i, ch in enumerate(reversed(number)):
        c = _VERHOEFF_D[c][_VERHOEFF_P[i % 8][int(ch)]]
    return c == 0


def verhoeff_check_digit(number: str) -> str:
    _inv = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9]
    c = 0
    for i, ch in enumerate(reversed(number)):
        c = _VERHOEFF_D[c][_VERHOEFF_P[(i + 1) % 8][int(ch)]]
    return str(_inv[c])


def luhn_valid(number: str) -> bool:
    total, alt = 0, False
    for ch in reversed(number):
        d = int(ch)
        if alt:
            d = d * 2 - 9 if d > 4 else d * 2
        total += d
        alt = not alt
    return total % 10 == 0


_GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def gstin_valid(gstin: str) -> bool:
    if len(gstin) != 15:
        return False
    total = 0
    for i, ch in enumerate(gstin[:14]):
        v = _GST_CHARS.index(ch) * (2 if i % 2 else 1)
        total += v // 36 + v % 36
    return _GST_CHARS[(36 - total % 36) % 36] == gstin[14]


# --- detectors ----------------------------------------------------------------------------------------------------

UPI_HANDLES = (
    "ybl|ibl|axl|okaxis|oksbi|okhdfcbank|okicici|paytm|ptyes|ptaxis|pthdfc|ptsbi|upi|apl|yapl|rapl|sbi|icici|hdfcbank|"
    "axisbank|kotak|indus|yesbank|federal|idfcbank|aubank|jupiteraxis|fbl|freecharge|airtel|jio|postbank|barodampay|"
    "pnb|cnrb|unionbank|boi|kbl|rbl|dbs|hsbc|citi|sc|idbi|waicici|wahdfcbank|wasbi|waaxis|timecosmos|slice|superyes|navi"
)

PATTERNS: dict[str, re.Pattern[str]] = {
    "AADHAAR": re.compile(r"(?<![\d])[2-9]\d{3}[\s\-]?\d{4}[\s\-]?\d{4}(?![\d])"),
    "PAN": re.compile(r"(?<![A-Za-z0-9])[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z](?![A-Za-z0-9])"),
    "CARD": re.compile(r"(?<![\d])(?:\d[\s\-]?){12,18}\d(?![\d])"),
    "UPI": re.compile(rf"(?<![\w.\-])[A-Za-z0-9.\-_]{{2,64}}@(?:{UPI_HANDLES})(?![\w.])", re.I),
    "IFSC": re.compile(r"(?<![A-Za-z0-9])[A-Z]{4}0[A-Z0-9]{6}(?![A-Za-z0-9])"),
    "GSTIN": re.compile(r"(?<![A-Za-z0-9])\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z](?![A-Za-z0-9])"),
    "PHONE": re.compile(r"(?<![\d+])(?:\+91[\s\-]?|0)?[6-9]\d{4}[\s\-]?\d{5}(?![\d])"),
    "EMAIL": re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+"),
    "PASSPORT": re.compile(r"(?<![A-Za-z0-9])[A-PR-WY][1-9]\d{2}\d{4}[1-9](?![A-Za-z0-9])"),
    "VOTER_ID": re.compile(r"(?<![A-Za-z0-9])[A-Z]{3}\d{7}(?![A-Za-z0-9])"),
    "CVV": re.compile(r"(?i)\b(?:cvv|cvc|card\s*verification)\D{0,12}(\d{3,4})\b"),
    "BANK_ACCOUNT": re.compile(r"(?i)\b(?:a/?c|account)\s*(?:no\.?|number|#)?\s*[:\-]?\s*(\d{9,18})\b"),
}

LABELS = {
    "AADHAAR": "Aadhaar number", "PAN": "PAN", "CARD": "card number", "UPI": "UPI ID", "IFSC": "IFSC code",
    "GSTIN": "GSTIN", "PHONE": "mobile number", "EMAIL": "email address", "PASSPORT": "passport number",
    "VOTER_ID": "voter ID", "CVV": "card CVV", "BANK_ACCOUNT": "bank account number",
}

#: data classes that are sensitive enough to never leave without an explicit policy grant
SENSITIVE = {"AADHAAR", "PAN", "CARD", "CVV", "BANK_ACCOUNT", "PASSPORT", "VOTER_ID", "GSTIN"}


@dataclass(frozen=True)
class PiiMatch:
    kind: str
    value: str
    start: int
    end: int

    @property
    def normalized(self) -> str:
        return normalize(self.kind, self.value)


def normalize(kind: str, value: str) -> str:
    if kind in {"AADHAAR", "CARD", "PHONE", "CVV", "BANK_ACCOUNT"}:
        digits = re.sub(r"\D", "", value)
        if kind == "PHONE":
            digits = digits[-10:]
        return digits
    if kind in {"EMAIL", "UPI"}:
        return value.strip().lower()
    return re.sub(r"[^A-Za-z0-9]", "", value).upper()


def _valid(kind: str, raw: str) -> bool:
    n = normalize(kind, raw)
    if kind == "AADHAAR":
        return len(n) == 12 and verhoeff_valid(n)
    if kind == "CARD":
        return 13 <= len(n) <= 19 and luhn_valid(n) and n[0] in "23456" and len(set(n)) > 1
    if kind == "GSTIN":
        return gstin_valid(n)
    return True


def find_pii(text: str, kinds: set[str] | None = None) -> list[PiiMatch]:
    """All identifiers in `text`, longest/most specific first, without overlapping spans."""
    found: list[PiiMatch] = []
    for kind, pattern in PATTERNS.items():
        if kinds and kind not in kinds:
            continue
        for m in pattern.finditer(text):
            if m.lastindex:  # keyword-anchored patterns capture just the value
                value, start, end = m.group(1), m.start(1), m.end(1)
            else:
                value, start, end = m.group(0), m.start(), m.end()
            if _valid(kind, value):
                found.append(PiiMatch(kind, value, start, end))
    # resolve overlaps: prefer validated, specific kinds over generic digit runs
    priority = {k: i for i, k in enumerate(
        ["CVV", "BANK_ACCOUNT", "GSTIN", "PAN", "AADHAAR", "CARD", "UPI", "EMAIL", "IFSC", "PASSPORT", "VOTER_ID", "PHONE"])}
    found.sort(key=lambda m: (priority.get(m.kind, 99), -(m.end - m.start)))
    taken: list[PiiMatch] = []
    for m in found:
        if all(m.end <= t.start or m.start >= t.end for t in taken):
            taken.append(m)
    return sorted(taken, key=lambda m: m.start)


def mask(kind: str, value: str) -> str:
    n = normalize(kind, value)
    if kind in {"EMAIL", "UPI"} and "@" in n:
        user, host = n.split("@", 1)
        return (user[:2] + "•" * max(1, len(user) - 2)) + "@" + host
    if len(n) <= 4:
        return "•" * len(n)
    keep = 4 if kind in {"CARD", "AADHAAR", "BANK_ACCOUNT", "PHONE"} else 2
    head = n[:2] if kind in {"PAN", "GSTIN", "PASSPORT", "VOTER_ID", "IFSC"} else ""
    return head + "•" * (len(n) - keep - len(head)) + n[-keep:]
