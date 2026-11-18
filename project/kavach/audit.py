"""The flight recorder: an append-only, hash-chained, HMAC-signed log of everything Kavach saw and decided.

Each entry's hash covers the previous entry's hash, so editing, deleting or reordering any entry breaks the chain
from that point on. The HMAC proves the entries were written by this Kavach instance and not re-forged with a
recomputed chain.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import tempfile
import threading
from copy import deepcopy
from pathlib import Path
from typing import Any

from .models import now_iso

GENESIS = "0" * 64


def signing_secret(directory: str | Path | None = None) -> bytes:
    """An unpredictable key, persisted atomically and privately when the recorder survives a restart."""
    if directory is None:
        return secrets.token_bytes(32)
    root = Path(directory)
    root.mkdir(parents=True, exist_ok=True)
    keypath = root / ".signing-key"
    if not keypath.exists():
        fd, temporary = tempfile.mkstemp(prefix=".signing-key-", dir=root)
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(secrets.token_bytes(32))
                stream.flush()
                os.fsync(stream.fileno())
            try:
                os.link(temporary, keypath)  # Atomic create without replacing another process's key.
            except FileExistsError:
                pass
        finally:
            Path(temporary).unlink(missing_ok=True)
    if keypath.is_symlink():
        raise ValueError("the audit signing key must not be a symlink")
    key = keypath.read_bytes()
    if len(key) != 32:
        raise ValueError("the audit signing key must contain 32 bytes")
    keypath.chmod(0o600)
    return key


def _entry_hash(seq: int, ts: str, run_id: str, kind: str, payload: Any, prev_hash: str) -> str:
    body = json.dumps({"seq": seq, "ts": ts, "run_id": run_id, "kind": kind, "payload": payload,
                       "prev_hash": prev_hash}, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


class AuditLog:
    def __init__(self, secret: bytes, directory: str | Path | None = None) -> None:
        self._secret = secret
        self._dir = Path(directory) if directory else None
        if self._dir:
            self._dir.mkdir(parents=True, exist_ok=True)
        self._mem: dict[str, list[dict[str, Any]]] = {}
        #: Signed originals of entries edited by the tamper demo, by run and seq (on disk too when persisted).
        self._kept: dict[str, dict[str, dict[str, Any]]] = {}
        self._lock = threading.Lock()

    def _path(self, run_id: str) -> Path | None:
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,199}", run_id):
            raise ValueError("invalid audit run id")
        path = self._dir / f"{run_id}.jsonl" if self._dir else None
        if path and (path.is_symlink() or path.resolve().parent != self._dir.resolve()):
            raise ValueError("audit path must stay inside its directory")
        return path

    def append(self, run_id: str, kind: str, payload: Any) -> dict[str, Any]:
        with self._lock:
            path = self._path(run_id)
            if run_id not in self._mem:
                entries = self.entries(run_id)
                if self._verify_entries(run_id, entries)[0] is False:
                    raise ValueError("cannot append to a damaged audit chain")
                self._mem[run_id] = entries
            entries = self._mem[run_id]
            prev = entries[-1]["hash"] if entries else GENESIS
            seq = len(entries) + 1
            ts = now_iso()
            payload = json.loads(json.dumps(payload, ensure_ascii=False, default=str))
            h = _entry_hash(seq, ts, run_id, kind, payload, prev)
            mac = hmac.new(self._secret, h.encode(), hashlib.sha256).hexdigest()
            entry = {"seq": seq, "ts": ts, "run_id": run_id, "kind": kind, "payload": payload,
                     "prev_hash": prev, "hash": h, "hmac": mac}
            if path:
                with path.open("a", encoding="utf-8") as fh:
                    fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
            entries.append(entry)
            return deepcopy(entry)

    def entries(self, run_id: str) -> list[dict[str, Any]]:
        path = self._path(run_id)
        if path and path.exists():
            entries = []
            for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
                if not line.strip():
                    continue
                try:
                    entry = json.loads(line)
                except (ValueError, TypeError):
                    entry = {"corrupt_record": line}
                entries.append(entry if isinstance(entry, dict) else {"corrupt_record": entry})
            return entries
        return deepcopy(self._mem.get(run_id, []))

    def verify(self, run_id: str) -> tuple[bool, int | None]:
        """(verified, first broken seq)."""
        return self._verify_entries(run_id, self.entries(run_id))

    def _verify_entries(self, run_id: str, entries: list[dict[str, Any]]) -> tuple[bool, int | None]:
        prev = GENESIS
        for i, e in enumerate(entries, start=1):
            try:
                expected = _entry_hash(e["seq"], e["ts"], e["run_id"], e["kind"], e["payload"], e["prev_hash"])
                mac_ok = hmac.compare_digest(e.get("hmac", ""),
                                            hmac.new(self._secret, expected.encode(), hashlib.sha256).hexdigest())
                valid = (type(e["seq"]) is int and e["seq"] == i and e["run_id"] == run_id
                         and e["prev_hash"] == prev and e["hash"] == expected and mac_ok)
            except (KeyError, TypeError, ValueError):
                valid = False
            if not valid:
                return False, i
            prev = e["hash"]
        return True, None

    def head(self, run_id: str) -> str:
        entries = self.entries(run_id)
        return entries[-1].get("hash", GENESIS) if entries else GENESIS

    def tamper(self, run_id: str) -> int:
        """Demo only: quietly edit one stored entry, the way an attacker covering their tracks would."""
        with self._lock:  # never interleave the rewrite with an append
            return self._tamper(run_id)

    def _tamper(self, run_id: str) -> int:
        entries = self.entries(run_id)
        if not entries:
            raise KeyError(run_id)
        decisions = [e for e in entries if e["kind"] == "decision"]
        target = (next((e for e in decisions if e["payload"].get("verdict") == "block"), None)
                  or next((e for e in decisions if e["payload"].get("verdict") != "allow"), None)
                  or entries[len(entries) // 2])
        # Keep the signed original, so the demo can be undone. Only the first edit of an entry is kept.
        originals = self._originals(run_id)
        originals.setdefault(str(target["seq"]), deepcopy(target))
        payload = target["payload"]
        if isinstance(payload, dict) and payload.get("verdict") not in (None, "allow"):
            payload["verdict"] = "allow"   # the cover-up: pretend the blocked action was fine
        else:
            target["payload"] = {"edited": True, "original": payload}
        self._write_originals(run_id, originals)
        self._write(run_id, entries)
        return target["seq"]

    def restorable(self, run_id: str) -> bool:
        """True when a tamper demo edited this run and its signed originals are still kept."""
        return bool(self._originals(run_id))

    def restore(self, run_id: str) -> tuple[bool, int | None]:
        """Undo the tamper demo by putting the kept originals back.

        The restored chain must verify with this instance's key, so this cannot be used to forge history: it only
        brings back entries that were signed here in the first place. Raises KeyError when nothing is kept and
        ValueError when the chain would still not verify (it is then left as it was).
        """
        with self._lock:
            return self._restore(run_id)

    def _restore(self, run_id: str) -> tuple[bool, int | None]:
        originals = self._originals(run_id)
        if not originals:
            raise KeyError(run_id)
        entries = self.entries(run_id)
        restored = [originals.get(str(e.get("seq")), e) for e in entries]
        verified, broken = self._verify_entries(run_id, restored)
        if not verified:
            raise ValueError(f"the chain would still be broken at entry #{broken}")
        self._write(run_id, restored)
        self._write_originals(run_id, {})
        return verified, broken

    def _write(self, run_id: str, entries: list[dict[str, Any]]) -> None:
        self._mem[run_id] = entries
        path = self._path(run_id)
        if path:
            path.write_text("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in entries), encoding="utf-8")

    def _originals_path(self, run_id: str) -> Path | None:
        path = self._path(run_id)
        return path.with_suffix(".originals.json") if path else None

    def _originals(self, run_id: str) -> dict[str, dict[str, Any]]:
        path = self._originals_path(run_id)
        if path and path.exists() and not path.is_symlink():
            try:
                kept = json.loads(path.read_text(encoding="utf-8"))
            except (ValueError, OSError):
                kept = {}
            return kept if isinstance(kept, dict) else {}
        return deepcopy(self._kept.get(run_id, {}))

    def _write_originals(self, run_id: str, originals: dict[str, dict[str, Any]]) -> None:
        self._kept[run_id] = deepcopy(originals)
        path = self._originals_path(run_id)
        if not path:
            return
        if originals:
            path.write_text(json.dumps(originals, ensure_ascii=False), encoding="utf-8")
        else:
            path.unlink(missing_ok=True)

    def export(self, run_id: str) -> dict[str, Any]:
        verified, broken = self.verify(run_id)
        return {"run_id": run_id, "exported_at": now_iso(), "verified": verified, "broken_at": broken,
                "head": self.head(run_id), "algorithm": "sha256 chain + hmac-sha256",
                "entries": self.entries(run_id)}

    def runs(self) -> list[str]:
        ids = set(self._mem)
        if self._dir:
            ids |= {p.stem for p in self._dir.glob("*.jsonl")}
        return sorted(ids)
