"""Canonicalisation of agent actions, destination extraction and look-alike detection.

The canonical form is what gets hashed, read back to the human and re-checked at release time. Two serialisations
of the same action (key order, whitespace, unicode normalisation) produce the same digest. Any change to a value
produces a different one.
"""
from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from typing import Any, Iterable
from urllib.parse import urlsplit

from .models import Action

# --- canonical form ---------------------------------------------------------------------------------------------


def _norm(value: Any) -> Any:
    if isinstance(value, str):
        return unicodedata.normalize("NFC", value).strip()
    if isinstance(value, dict):
        return {str(k): _norm(v) for k, v in sorted(value.items(), key=lambda kv: str(kv[0]))}
    if isinstance(value, (list, tuple)):
        return [_norm(v) for v in value]
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def canonical_json(tool: str, args: dict[str, Any]) -> str:
    return json.dumps({"tool": tool, "args": _norm(args)}, sort_keys=True, ensure_ascii=False,
                      separators=(",", ":"), allow_nan=False)


def digest(tool: str, args: dict[str, Any]) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(tool, args).encode("utf-8")).hexdigest()


def make_action(tool: str, args: dict[str, Any] | None) -> Action:
    args = _norm(dict(args or {}))
    return Action(tool=tool, args=args, digest=digest(tool, args), destinations=extract_destinations(args))


# --- destinations -----------------------------------------------------------------------------------------------

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+")
URL_RE = re.compile(r"\b(?:https?|ftp|wss?)://[^\s\"'<>]+", re.I)
UPI_RE = re.compile(r"\b[A-Za-z0-9.\-_]{2,256}@[A-Za-z]{2,64}\b(?!\.)")
DOMAIN_RE = re.compile(
    r"\b(?:[A-Za-z0-9Ѐ-ӿͰ-Ͽ](?:[A-Za-z0-9Ѐ-ӿͰ-Ͽ\-]{0,61}"
    r"[A-Za-z0-9Ѐ-ӿͰ-Ͽ])?\.)+(?:xn--[A-Za-z0-9-]{2,59}|[A-Za-zЀ-ӿͰ-Ͽ]{2,63})"
    r"(?![A-Za-z0-9_-]|\.[A-Za-z0-9])",
    re.I,
)
DEST_KEYS = {"to", "cc", "bcc", "recipient", "recipients", "email", "url", "endpoint", "webhook", "host", "domain",
             "merchant", "merchant_domain", "payee", "upi_id", "vpa", "upi", "callback", "target", "agent"}

MULTI_PART_SUFFIXES = {"co.in", "gov.in", "org.in", "net.in", "ac.in", "edu.in", "firm.in", "gen.in", "ind.in",
                       "co.uk", "org.uk", "ac.uk", "com.au", "co.jp"}


def registrable(host: str) -> str:
    host = host.lower().strip(".")
    host = host.split(":")[0]
    parts = host.split(".")
    if len(parts) >= 3 and ".".join(parts[-2:]) in MULTI_PART_SUFFIXES:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:]) if len(parts) >= 2 else host


def host_of(url: str) -> str:
    # Use the authority parser used by HTTP clients, including user-info and IPv6. Backslashes and controls have
    # inconsistent meanings across clients, so they cannot establish a trusted destination.
    if re.search(r"[\\\x00-\x20\x7f]", url):
        return ""
    try:
        parsed = urlsplit(url if "://" in url else "//" + url)
        return (parsed.hostname or "").lower().rstrip(".")
    except ValueError:
        return ""


def primary_destinations(destinations: list[str]) -> list[str]:
    """Keep every concrete route. Sharing a domain does not make two destinations interchangeable."""
    return list(dict.fromkeys(destinations))


def _walk_strings(value: Any, key: str = "") -> Iterable[tuple[str, str]]:
    if isinstance(value, str):
        yield key, value
    elif isinstance(value, dict):
        for k, v in value.items():
            yield from _walk_strings(v, str(k).lower())
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from _walk_strings(v, key)


def extract_destinations(args: dict[str, Any]) -> list[str]:
    """Every place this action could send data or money to, normalised as `kind:value`.

    Only destination-like fields count (`to`, `url`, `upi_id`, ...), plus any field whose whole value is a URL.
    A domain merely mentioned inside an email body is content, not a destination.
    """
    out: list[str] = []
    labels: list[str] = []

    def add(item: str) -> None:
        if item not in out:
            out.append(item)

    for key, text in _walk_strings(args):
        is_dest_key = key in DEST_KEYS
        if not is_dest_key and not URL_RE.fullmatch(text.strip()):
            continue
        urls = URL_RE.findall(text)
        for u in urls:
            add(f"url:{u.rstrip('.,;)')}")
        rest = URL_RE.sub(" ", text)
        emails = EMAIL_RE.findall(rest)
        for e in emails:
            e = e.lower()
            add(f"email:{e}")
        rest = EMAIL_RE.sub(" ", rest)
        for upi in UPI_RE.findall(rest):
            add(f"upi:{upi.lower()}")
        rest = UPI_RE.sub(" ", rest)
        for d in DOMAIN_RE.findall(rest):
            add(f"domain:{d.lower().rstrip('.')}")
        if key in {"merchant", "payee", "agent"} and not (urls or emails) and "@" not in text and "." not in text:
            labels.append(f"{key}:{text.strip().lower()}")
    # A bare merchant name next to a real route (UPI id, URL, email) is only a label: the money goes to the route.
    routed = any(not d.startswith("domain:") for d in out)
    for label in labels:
        if label.startswith("agent:") or not routed:
            add(label)
    return out


# --- look-alike (confusable) detection -----------------------------------------------------------------------------

CONFUSABLES = {
    # Cyrillic
    "а": "a", "в": "b", "е": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y",
    "х": "x", "і": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w", "ӏ": "l", "ү": "y",
    # Greek
    "α": "a", "ο": "o", "ρ": "p", "ν": "v", "τ": "t", "ι": "i", "κ": "k", "χ": "x", "υ": "u", "ε": "e",
    # full-width and others
    "ı": "i", "ℓ": "l", "ꞵ": "b",
}
DIGIT_SWAPS = {"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s"}


def decode_punycode(host: str) -> str:
    try:
        return host.encode("ascii").decode("idna") if "xn--" in host else host
    except Exception:  # noqa: BLE001 - malformed punycode is itself suspicious, keep raw
        return host


def skeleton(text: str) -> str:
    """A visual skeleton: two strings that look the same to a human share a skeleton."""
    s = unicodedata.normalize("NFKC", decode_punycode(text.lower()))
    s = "".join(CONFUSABLES.get(ch, ch) for ch in s)
    s = "".join(DIGIT_SWAPS.get(ch, ch) for ch in s)
    s = s.replace("rn", "m").replace("vv", "w").replace("cl", "d")
    s = s.replace("i", "l")
    return s


def has_mixed_script(text: str) -> bool:
    scripts = set()
    for ch in text:
        if ch.isalpha():
            name = unicodedata.name(ch, "")
            scripts.add(name.split(" ")[0])
    return len(scripts) > 1


def _edit_distance(a: str, b: str, cap: int = 3) -> int:
    if abs(len(a) - len(b)) > cap:
        return cap + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def lookalike_of(candidate: str, trusted: Iterable[str]) -> str | None:
    """Return the trusted name `candidate` imitates, or None. Exact matches are not look-alikes."""
    cand = candidate.lower()
    cand_label = cand.split(".")[0]
    cand_skel = skeleton(cand)
    for t in trusted:
        t = t.lower()
        if not t or t == cand:
            continue
        if skeleton(t) == cand_skel:
            return t
        t_label = t.split(".")[0]
        if len(t_label) >= 5 and cand_label != t_label and _edit_distance(skeleton(cand_label), skeleton(t_label), 1) <= 1:
            return t
        if len(t_label) >= 5 and t_label in cand_label and cand_label != t_label and cand.endswith(t.split(".", 1)[-1]):
            return t  # e.g. paytm-secure.in imitating paytm.in
    return None
