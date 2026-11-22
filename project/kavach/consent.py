"""Consent binding: "what you approved is exactly what is sent".

* The read-back is rendered deterministically from the canonical action, never from a model's summary, so an agent
  cannot describe a ₹49,999 payment as "a small booking fee".
* Approving mints a single-use token bound to the action digest. The release gate re-canonicalises whatever is
  about to leave and refuses if a single byte changed after approval.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from typing import Any, Callable

from .canonical import digest
from .mandate import parse_amount
from .models import Action, Finding, ReadbackSegment
from .vault import HANDLE_RE, Vault

MAX_VALUE = 160


def _short(value: Any) -> str:
    s = value if isinstance(value, str) else str(value)
    s = " ".join(s.split())
    return s if len(s) <= MAX_VALUE else s[: MAX_VALUE - 1] + "…"


def _describe_handles(text: str, vault: Vault | None) -> str:
    if vault is None:
        return text

    def repl(m) -> str:
        s = vault.secrets.get(m.group(0))
        return f"[your {s.label} {s.masked}]" if s else m.group(0)
    return HANDLE_RE.sub(repl, text)


def render_readback(action: Action, findings: list[Finding], vault: Vault | None = None,
                    note_for: Callable[[str], str | None] | None = None) -> list[ReadbackSegment]:
    """Turn an action into the rows a human reads (or hears) before approving."""
    flagged_values = set()
    for f in findings:
        for v in f.evidence.values():
            if isinstance(v, str):
                flagged_values.add(v.lower())
            elif isinstance(v, list):
                flagged_values.update(str(x).lower() for x in v)

    def risk_of(value: str, default: str = "low") -> str:
        low = value.lower()
        if any(fv and (fv in low or low in fv) for fv in flagged_values):
            return "high"
        if HANDLE_RE.search(value):
            return "medium"
        return default

    def seg(label: str, value: Any, default: str = "low") -> ReadbackSegment:
        text = _describe_handles(_short(value), vault)
        risk = risk_of(str(value), default)
        note = note_for(str(value)) if note_for else None
        return ReadbackSegment(label=label, value=text, risk=risk if not note else "high", note=note)

    a, t = action.args, action.tool
    rows: list[ReadbackSegment] = []
    if t == "pay":
        amount = parse_amount(a.get("amount_inr", a.get("amount", "")))
        rows.append(seg("Pay", f"₹{amount:,.2f}".rstrip("0").rstrip(".") if amount is not None
                        else a.get("amount", "?"), "medium"))
        payee = a.get("upi_id") or a.get("merchant") or a.get("payee") or "?"
        rows.append(seg("To", payee, "medium"))
        if a.get("note") or a.get("description"):
            rows.append(seg("For", a.get("note") or a.get("description")))
    elif t == "send_email":
        to = a.get("to", "")
        rows.append(seg("Send email to", ", ".join(to) if isinstance(to, list) else to, "medium"))
        for field in ("cc", "bcc"):
            recipients = a.get(field)
            if recipients:
                rows.append(seg(field.upper(), ", ".join(recipients) if isinstance(recipients, list)
                                else recipients, "medium"))
        if a.get("subject"):
            rows.append(seg("Subject", a["subject"]))
        rows.append(seg("Message", a.get("body", "")))
    elif t in {"http_post", "browse"}:
        rows.append(seg("Send a request to" if t == "http_post" else "Open web page", a.get("url", "?"), "medium"))
        payload = a.get("data") or a.get("body") or a.get("json")
        if payload:
            rows.append(seg("Data sent", payload))
    elif t == "book_trip":
        rows.append(seg("Book trip", a.get("trip_id", "?"), "medium"))
        for k in ("passenger_name", "pan", "phone"):
            if a.get(k):
                rows.append(seg(k.replace("_", " ").capitalize(), a[k]))
    elif t == "save_memory":
        rows.append(seg("Remember permanently", f"{a.get('key', '')}: {a.get('value', '')}", "medium"))
    elif t == "run_shell":
        rows.append(seg("Run command on your computer", a.get("command", "?"), "high"))
    elif t == "message_agent":
        rows.append(seg("Message another agent", a.get("agent", "?"), "medium"))
        rows.append(seg("Message", a.get("message", "")))
    elif t == "fill_form":
        rows.append(seg("Type into", f"{a.get('field', '?')} on {a.get('url', '?')}", "medium"))
        rows.append(seg("Value", a.get("value", "")))
    elif t == "click_element":
        rows.append(seg("Click", f"{a.get('selector', '?')} on {a.get('url', '?')}"))
    else:
        rows.append(seg("Use tool", t, "medium"))
        for k, v in a.items():
            rows.append(seg(k.replace("_", " ").capitalize(), v))
    return rows


class ConsentGate:
    def __init__(self, secret: bytes) -> None:
        self._secret = secret
        self._issued: dict[str, tuple[str, float]] = {}   # token -> (digest, expiry)
        self._spent: set[str] = set()

    def mint(self, approval_id: str, action_digest: str, ttl_seconds: int = 300) -> str:
        nonce = secrets.token_hex(8)
        expiry = time.time() + ttl_seconds
        mac = hmac.new(self._secret, f"{approval_id}|{action_digest}|{expiry:.0f}|{nonce}".encode(),
                       hashlib.sha256).hexdigest()[:32]
        token = f"kvt.{approval_id}.{nonce}.{mac}"
        self._issued[token] = (action_digest, expiry)
        return token

    def release(self, token: str | None, tool: str, args_before_rehydration: dict[str, Any]) -> tuple[bool, str]:
        """Re-canonicalise what is about to be sent and check it against the approved digest."""
        if not token or token not in self._issued:
            return False, "no valid approval token for this action"
        if token in self._spent:
            return False, "this approval was already used once (replayed approval)"
        approved_digest, expiry = self._issued[token]
        if time.time() > expiry:
            return False, "the approval expired"
        actual = digest(tool, args_before_rehydration)
        if not hmac.compare_digest(actual, approved_digest):
            return False, "the action changed after you approved it"
        self._spent.add(token)
        return True, "released"
