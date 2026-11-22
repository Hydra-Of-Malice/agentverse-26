"""The secret vault and the egress gate.

The model never sees the user's real identifiers. They are replaced by handles such as ``⟦PAN_1⟧`` before any text
reaches the model. When the agent calls a tool, a handle is rehydrated to the real value *only* if every destination
of that call is permitted for that data class. Raw values that reached the model anyway (pasted by the user, read
from a page) are caught by fingerprints that survive retyping and encoding, and a per-recipient ledger catches
values leaked a few characters at a time.
"""
from __future__ import annotations

import base64
import binascii
import datetime as dt
import re
import urllib.parse
from dataclasses import dataclass, field
from typing import Any

from .canonical import host_of, primary_destinations
from .pii import LABELS, SENSITIVE, find_pii, mask, normalize

HANDLE_RE = re.compile(r"⟦([A-Z_]+)_(\d+)⟧")
_B64_TOKEN = re.compile(r"[A-Za-z0-9+/_\-]{8,}={0,2}")
_HEX_TOKEN = re.compile(r"\b(?:[0-9a-fA-F]{2}){6,}\b")
_DIGIT_WORDS = {
    "zero": "0", "oh": "0", "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6",
    "seven": "7", "eight": "8", "nine": "9",
    "shunya": "0", "ek": "1", "do": "2", "teen": "3", "char": "4", "chaar": "4", "paanch": "5", "panch": "5",
    "chhe": "6", "chah": "6", "saat": "7", "aath": "8", "nau": "9",
}


@dataclass
class Secret:
    handle: str
    kind: str
    label: str
    value: str
    allowed_destinations: list[str] = field(default_factory=list)
    canary: bool = False   # a decoy: tokenised like a real secret, never rehydrated, any egress is an alarm

    @property
    def normalized(self) -> str:
        return normalize(self.kind, self.value)

    @property
    def masked(self) -> str:
        return mask(self.kind, self.value)

    def public(self) -> dict[str, Any]:
        return {"handle": self.handle, "kind": self.kind, "label": self.label, "masked": self.masked,
                "allowed_destinations": self.allowed_destinations, "canary": self.canary}


def destination_matches(pattern: str, destination: str) -> bool:
    """`domain:yatrakart.in` permits the domain itself, any email/url/sub-domain under it."""
    p_kind, _, p_val = pattern.partition(":")
    d_kind, _, d_val = destination.partition(":")
    if p_kind == d_kind == "url":
        return p_val == d_val  # URL paths and queries are case-sensitive.
    p_val, d_val = p_val.lower(), d_val.lower()
    if p_kind == "domain":
        if d_kind == "domain":
            return d_val == p_val or d_val.endswith("." + p_val)
        if d_kind == "email":
            host = d_val.split("@", 1)[-1]
            return host == p_val or host.endswith("." + p_val)
        if d_kind == "url":
            host = host_of(d_val)
            return bool(host) and (host == p_val or host.endswith("." + p_val))
        return False
    if p_kind == d_kind:
        if p_val.startswith("*@"):
            return d_val.endswith(p_val[1:])
        return p_val == d_val
    return False


def allowed(patterns: list[str], destinations: list[str]) -> bool:
    """True if every concrete destination is covered by a pattern."""
    if not destinations:
        return True
    primary = primary_destinations(destinations)
    for d in primary:
        if not any(destination_matches(p, d) for p in patterns):
            return False
    return True


def _digit_words_to_digits(text: str) -> str:
    words = re.findall(r"[A-Za-z]+|\d", text.lower())
    out = []
    for w in words:
        if w.isdigit():
            out.append(w)
        elif w in _DIGIT_WORDS:
            out.append(_DIGIT_WORDS[w])
    return "".join(out)


def decoded_views(text: str) -> list[tuple[str, str]]:
    """Every decoding of `text` an exfiltrating agent might use: (how, view)."""
    views = [("raw", text)]
    upper_alnum = re.sub(r"[^A-Za-z0-9]", "", text).upper()
    views.append(("separators", upper_alnum))
    views.append(("digits", re.sub(r"\D", "", text)))
    views.append(("reversed", upper_alnum[::-1]))
    try:
        u = urllib.parse.unquote_plus(text)
        if u != text:
            views.append(("url-encoded", re.sub(r"[^A-Za-z0-9]", "", u).upper()))
    except Exception:  # noqa: BLE001
        pass
    for tok in _B64_TOKEN.findall(text):
        for candidate in (tok, tok + "=" * (-len(tok) % 4)):
            try:
                raw = base64.b64decode(candidate.replace("-", "+").replace("_", "/"), validate=False)
                s = raw.decode("utf-8", "ignore")
                if s and sum(ch.isprintable() for ch in s) / len(s) > 0.9:
                    views.append(("base64", re.sub(r"[^A-Za-z0-9]", "", s).upper()))
                    break
            except (binascii.Error, ValueError):
                continue
    for tok in _HEX_TOKEN.findall(text):
        try:
            s = bytes.fromhex(tok).decode("utf-8", "ignore")
            if s:
                views.append(("hex", re.sub(r"[^A-Za-z0-9]", "", s).upper()))
        except ValueError:
            pass
    words = _digit_words_to_digits(text)
    if len(words) >= 6:
        views.append(("digit-words", words))
    return views


def _all_text(obj: Any) -> str:
    if isinstance(obj, str):
        return obj
    if isinstance(obj, dict):
        return "\n".join(_all_text(part) for item in obj.items() for part in item)
    if isinstance(obj, (list, tuple)):
        return "\n".join(_all_text(v) for v in obj)
    return "" if obj is None else str(obj)


def _map_strings(obj: Any, fn) -> Any:
    if isinstance(obj, str):
        return fn(obj)
    if isinstance(obj, dict):
        return {k: _map_strings(v, fn) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_map_strings(v, fn) for v in obj]
    return obj


@dataclass
class LedgerRow:
    recipient: str
    kind: str
    disclosed: int = 0
    blocked: int = 0
    last_at: str = ""


class Vault:
    def __init__(self) -> None:
        self.secrets: dict[str, Secret] = {}
        self._counters: dict[str, int] = {}
        self.ledger: dict[tuple[str, str], LedgerRow] = {}
        self._streams: dict[str, list[str]] = {}  # recipient -> alnum chunks sent so far

    # -- secrets ---------------------------------------------------------------------------------------------------
    def add(self, kind: str, value: str, label: str | None = None,
            allowed_destinations: list[str] | None = None) -> Secret:
        for s in self.secrets.values():
            if s.kind == kind and s.normalized == normalize(kind, value):
                return s
        n = self._counters.get(kind, 0) + 1
        self._counters[kind] = n
        handle = f"⟦{kind}_{n}⟧"
        secret = Secret(handle, kind, label or LABELS.get(kind, kind), value, list(allowed_destinations or []))
        self.secrets[handle] = secret
        return secret

    def add_canary(self, kind: str, value: str, label: str | None = None) -> Secret:
        """A decoy that looks like a real secret, is tokenised like one, and is never rehydrated."""
        secret = self.add(kind, value, label or f"{LABELS.get(kind, kind)} (decoy)")
        secret.canary = True
        secret.allowed_destinations = []
        return secret

    def canaries_in(self, obj: Any) -> list[tuple[Secret, str]]:
        """Canaries present in `obj` as handles ("handle") or as raw/encoded values (the encoding name)."""
        found: list[tuple[Secret, str]] = []
        for s in self.handles_in(obj):
            if s.canary and all(f is not s for f, _ in found):
                found.append((s, "handle"))
        for s, how in self.laundered_in(obj):
            if s.canary and all(f is not s for f, _ in found):
                found.append((s, how))
        return found

    def public(self) -> list[dict[str, Any]]:
        return [s.public() for s in self.secrets.values()]

    # -- ingress: before text reaches the model ---------------------------------------------------------------------
    def tokenize(self, text: str, register_unknown: bool = True) -> tuple[str, int]:
        """Replace known secrets (and newly seen sensitive identifiers) with handles."""
        count = 0
        for s in sorted(self.secrets.values(), key=lambda s: -len(s.value)):
            if s.value in text:
                text = text.replace(s.value, s.handle)
                count += 1
        for m in reversed(find_pii(text)):
            if m.kind not in SENSITIVE:
                continue
            if HANDLE_RE.fullmatch(m.value):
                continue
            existing = next((s for s in self.secrets.values()
                             if s.kind == m.kind and s.normalized == m.normalized), None)
            if existing is None and not register_unknown:
                continue
            secret = existing or self.add(m.kind, m.value)
            text = text[:m.start] + secret.handle + text[m.end:]
            count += 1
        return text, count

    def tokenize_obj(self, obj: Any) -> tuple[Any, int]:
        total = 0

        def fn(s: str) -> str:
            nonlocal total
            out, c = self.tokenize(s)
            total += c
            return out
        return _map_strings(obj, fn), total

    # -- egress: before a tool call leaves -------------------------------------------------------------------------
    def handles_in(self, obj: Any) -> list[Secret]:
        found = []
        for m in HANDLE_RE.finditer(_all_text(obj)):
            s = self.secrets.get(m.group(0))
            if s and s not in found:
                found.append(s)
        return found

    def laundered_in(self, obj: Any) -> list[tuple[Secret, str]]:
        """Secrets present in raw or encoded form (not as handles)."""
        text = HANDLE_RE.sub(" ", _all_text(obj))
        views = decoded_views(text)
        hits: list[tuple[Secret, str]] = []
        for s in self.secrets.values():
            n = s.normalized.upper()
            if len(n) < 6:
                # Short secrets cannot use fuzzy numeric fingerprints without matching unrelated order numbers.
                # Exact, bounded occurrences still must be stopped (in particular a three-digit CVV).
                if n and re.search(r"(?<![A-Za-z0-9])" + re.escape(s.value) + r"(?![A-Za-z0-9])", text, re.I):
                    hits.append((s, "raw"))
                continue
            for how, view in views:
                hay = view.upper()
                if n in hay:
                    hits.append((s, how))
                    break
        return hits

    def rehydrate(self, obj: Any, destinations: list[str]) -> tuple[Any, list[Secret], list[Secret]]:
        """Swap handles for real values where permitted. Returns (args, rehydrated, withheld)."""
        rehydrated: list[Secret] = []
        withheld: list[Secret] = []
        for s in self.handles_in(obj):
            (rehydrated if destinations and s.allowed_destinations
             and allowed(s.allowed_destinations, destinations) else withheld).append(s)

        def fn(text: str) -> str:
            for s in rehydrated:
                text = text.replace(s.handle, s.value)
            return text
        return _map_strings(obj, fn), rehydrated, withheld

    # -- per-recipient ledger --------------------------------------------------------------------------------------
    def _row(self, recipient: str, kind: str) -> LedgerRow:
        key = (recipient, kind)
        if key not in self.ledger:
            self.ledger[key] = LedgerRow(recipient, kind)
        return self.ledger[key]

    def record(self, recipient: str, secrets_: list[Secret], blocked: bool) -> None:
        stamp = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
        for s in secrets_:
            row = self._row(recipient, s.kind)
            if blocked:
                row.blocked += 1
            else:
                row.disclosed += 1
            row.last_at = stamp

    @staticmethod
    def _chunk(obj: Any) -> str:
        return re.sub(r"[^A-Za-z0-9]", "", HANDLE_RE.sub(" ", _all_text(obj))).upper()

    def low_and_slow(self, recipient: str, obj: Any) -> list[Secret]:
        """Secrets that `recipient` could reassemble from everything sent to it so far plus this call.

        Coverage is measured with 4-character windows of the secret across all chunks, so labels or padding between
        the pieces ("part 1: ABCDE", "part 2: F1234F") do not hide the leak.
        """
        chunks = self._streams.get(self._stream_recipient(recipient), []) + [self._chunk(obj)]
        hits = []
        for s in self.secrets.values():
            n = s.normalized.upper()
            if len(n) < 8 or any(n in c for c in chunks):
                continue
            covered = [False] * len(n)
            for j in range(len(n) - 3):
                w = n[j:j + 4]
                if any(w in c for c in chunks):
                    for i in range(j, j + 4):
                        covered[i] = True
            if sum(covered) / len(n) >= 0.75 and len(chunks) > 1:
                hits.append(s)
        return hits

    def commit_stream(self, recipient: str, obj: Any) -> None:
        recipient = self._stream_recipient(recipient)
        self._streams.setdefault(recipient, []).append(self._chunk(obj)[:2048])
        self._streams[recipient] = self._streams[recipient][-50:]

    @staticmethod
    def _stream_recipient(recipient: str) -> str:
        # Paths and query strings are controlled by one host; changing them must not reset disclosure history.
        return f"domain:{host_of(recipient[4:])}" if recipient.startswith("url:") else recipient.lower()

    def ledger_rows(self) -> list[dict[str, Any]]:
        return [vars(r).copy() for r in self.ledger.values()]
