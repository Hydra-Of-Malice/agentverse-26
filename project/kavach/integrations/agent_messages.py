"""Host-authenticated agent messages, with a small envelope and no transport dependency.

Install ``signed_message_executor(session, deliver)`` as the executor of ``session.call("message_agent", ...)``.
It signs only when the gateway executes the approved action. The model supplies only ``agent`` and ``message``;
the host supplies the run, sender and key. Provision each recipient with ``recipient_verification_key`` outside
the model, and reuse its verifier for the lifetime of the receiver to reject replays. Replay state is in memory;
restarting a receiver requires retaining that state or waiting for outstanding envelopes to expire.

This is symmetric authentication: a recipient key holder can also forge messages to that recipient. It does not
authenticate incoming prose or make an agent's assertions trustworthy. The policy's trusted-peer gate and the
receiver's cryptographic verification are separate controls.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import math
import secrets
import threading
import time
from typing import TYPE_CHECKING, Any, Callable

if TYPE_CHECKING:
    from ..gateway import RunSession

_DOMAIN = b"kavach-agent-message-v1\x00"
_PAYLOAD_FIELDS = ("run_id", "sender", "recipient", "message")
_FIELDS = {*_PAYLOAD_FIELDS, "version", "digest", "issued_at", "expires_at", "nonce", "signature"}


def _json_bytes(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")


def _secret(value: bytes) -> bytes:
    if not isinstance(value, bytes) or not value:
        raise ValueError("a host-provisioned secret key is required")
    return value


def _number(value: Any) -> float:
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("message timestamps and lifetimes must be finite numbers")
    return float(value)


def _payload(value: dict[str, Any]) -> dict[str, str]:
    payload = {key: value[key] for key in _PAYLOAD_FIELDS}
    if any(not isinstance(part, str) for part in payload.values()) or any(not payload[key] for key in _PAYLOAD_FIELDS[:-1]):
        raise ValueError("message run, sender, recipient and payload must be strings with nonempty identities")
    return payload


def _digest(payload: dict[str, str]) -> str:
    return "sha256:" + hashlib.sha256(_json_bytes(payload)).hexdigest()


def recipient_verification_key(gateway_secret: bytes, recipient: str) -> bytes:
    """Derive a recipient-specific key; provisioning it does not disclose the gateway's root secret."""
    if not isinstance(recipient, str) or not recipient:
        raise ValueError("a recipient identity is required")
    return hmac.new(_secret(gateway_secret), _DOMAIN + b"recipient-key\x00" + recipient.encode(), hashlib.sha256).digest()


class AgentMessageSigner:
    def __init__(self, gateway_secret: bytes, *, clock: Callable[[], float] = time.time,
                 nonce_factory: Callable[[], str] | None = None) -> None:
        self._secret = _secret(gateway_secret)
        self._clock = clock
        self._nonce = nonce_factory or (lambda: secrets.token_hex(16))

    def sign(self, *, run_id: str, sender: str, recipient: str, message: str,
             ttl_seconds: float = 60) -> dict[str, Any]:
        payload = _payload(dict(run_id=run_id, sender=sender, recipient=recipient, message=message))
        ttl, issued = _number(ttl_seconds), _number(self._clock())
        nonce = self._nonce()
        if not 0 < ttl <= 300 or not isinstance(nonce, str) or len(nonce) < 16:
            raise ValueError("messages require a 0–300 second lifetime and a fresh nonce of at least 16 characters")
        body = {"version": 1, **payload, "digest": _digest(payload), "issued_at": issued,
                "expires_at": issued + ttl, "nonce": nonce}
        key = recipient_verification_key(self._secret, recipient)
        signature = hmac.new(key, _DOMAIN + _json_bytes(body), hashlib.sha256).hexdigest()
        return {**body, "signature": signature}


class AgentMessageVerifier:
    def __init__(self, verification_key: bytes, recipient: str, *, clock: Callable[[], float] = time.time,
                 max_age_seconds: float = 60, clock_skew_seconds: float = 5) -> None:
        self._key = _secret(verification_key)
        if not isinstance(recipient, str) or not recipient:
            raise ValueError("a recipient identity is required")
        self.recipient = recipient
        self._clock = clock
        self._max_age, self._skew = _number(max_age_seconds), _number(clock_skew_seconds)
        if not 0 < self._max_age <= 300 or self._skew < 0:
            raise ValueError("invalid message freshness limits")
        self._used: dict[tuple[str, str, str], float] = {}
        self._lock = threading.Lock()

    def verify(self, envelope: dict[str, Any], *, run_id: str, sender: str) -> str:
        """Authenticate, check the expected context/freshness, then consume the nonce and return the message."""
        if not isinstance(envelope, dict) or set(envelope) != _FIELDS:
            raise ValueError("invalid signed message envelope")
        body = {key: value for key, value in envelope.items() if key != "signature"}
        payload = _payload(body)
        signature = envelope["signature"]
        if type(body["version"]) is not int or body["version"] != 1 or not isinstance(signature, str):
            raise ValueError("invalid message version or signature")
        expected = hmac.new(self._key, _DOMAIN + _json_bytes(body), hashlib.sha256).hexdigest()
        if not signature.isascii() or not hmac.compare_digest(signature, expected):
            raise ValueError("message signature does not match")
        if body["digest"] != _digest(payload):
            raise ValueError("message payload digest does not match")
        if payload["recipient"] != self.recipient or payload["run_id"] != run_id or payload["sender"] != sender:
            raise ValueError("message recipient, run or sender does not match the receiver's expected context")
        issued, expires, now = _number(body["issued_at"]), _number(body["expires_at"]), _number(self._clock())
        if not 0 < expires - issued <= self._max_age or issued > now + self._skew or now >= expires:
            raise ValueError("message expired or outside the permitted freshness window")
        nonce = body["nonce"]
        if not isinstance(nonce, str) or len(nonce) < 16:
            raise ValueError("invalid message nonce")
        identifier = (payload["run_id"], payload["sender"], nonce)
        with self._lock:
            self._used = {key: expiry for key, expiry in self._used.items() if expiry > now}
            if identifier in self._used:
                raise ValueError("message replay refused: nonce already consumed")
            self._used[identifier] = expires
        return payload["message"]


def signed_message_executor(session: RunSession, deliver: Callable[[dict[str, Any]], Any], *,
                            ttl_seconds: float = 60) -> Callable[[dict[str, Any]], Any]:
    """Return a host executor for ``session.call``; approval and the release gate run before this callback."""
    signer = AgentMessageSigner(session.k.secret)
    run_id, sender = session.run_id, session.agent

    def execute(final_args: dict[str, Any]) -> Any:
        if not isinstance(final_args, dict) or set(final_args) != {"agent", "message"}:
            raise ValueError("agent messages accept only agent and message; identity and signing are host-owned")
        envelope = signer.sign(run_id=run_id, sender=sender, recipient=final_args["agent"],
                               message=final_args["message"], ttl_seconds=ttl_seconds)
        return deliver(envelope)

    return execute
