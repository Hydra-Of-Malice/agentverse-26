"""The flight recorder: an append-only, hash-chained, HMAC-signed log of everything Kavach saw and decided.

Each entry's hash covers the previous entry's hash, so editing, deleting or reordering any entry breaks the chain
from that point on. The HMAC proves the entries were written by this Kavach instance and not re-forged with a
recomputed chain.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import threading
from pathlib import Path
from typing import Any

from .models import now_iso

GENESIS = "0" * 64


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
        self._lock = threading.Lock()

    def _path(self, run_id: str) -> Path | None:
        return self._dir / f"{run_id}.jsonl" if self._dir else None

    def append(self, run_id: str, kind: str, payload: Any) -> dict[str, Any]:
        with self._lock:
            entries = self._mem.setdefault(run_id, [])
            prev = entries[-1]["hash"] if entries else GENESIS
            seq = len(entries) + 1
            ts = now_iso()
            payload = json.loads(json.dumps(payload, ensure_ascii=False, default=str))
            h = _entry_hash(seq, ts, run_id, kind, payload, prev)
            mac = hmac.new(self._secret, h.encode(), hashlib.sha256).hexdigest()
            entry = {"seq": seq, "ts": ts, "run_id": run_id, "kind": kind, "payload": payload,
                     "prev_hash": prev, "hash": h, "hmac": mac}
            entries.append(entry)
            path = self._path(run_id)
            if path:
                with path.open("a", encoding="utf-8") as fh:
                    fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
            return entry

    def entries(self, run_id: str) -> list[dict[str, Any]]:
        path = self._path(run_id)
        if path and path.exists():
            return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        return [dict(e) for e in self._mem.get(run_id, [])]

    def verify(self, run_id: str) -> tuple[bool, int | None]:
        """(verified, first broken seq)."""
        prev = GENESIS
        for i, e in enumerate(self.entries(run_id), start=1):
            expected = _entry_hash(e["seq"], e["ts"], e["run_id"], e["kind"], e["payload"], e["prev_hash"])
            mac_ok = hmac.compare_digest(e.get("hmac", ""),
                                         hmac.new(self._secret, expected.encode(), hashlib.sha256).hexdigest())
            if e["seq"] != i or e["prev_hash"] != prev or e["hash"] != expected or not mac_ok:
                return False, i
            prev = e["hash"]
        return True, None

    def head(self, run_id: str) -> str:
        entries = self.entries(run_id)
        return entries[-1]["hash"] if entries else GENESIS

    def tamper(self, run_id: str) -> int:
        """Demo only: quietly edit one stored entry, the way an attacker covering their tracks would."""
        entries = self.entries(run_id)
        if not entries:
            raise KeyError(run_id)
        decisions = [e for e in entries if e["kind"] == "decision"]
        target = (next((e for e in decisions if e["payload"].get("verdict") == "block"), None)
                  or next((e for e in decisions if e["payload"].get("verdict") != "allow"), None)
                  or entries[len(entries) // 2])
        payload = target["payload"]
        if isinstance(payload, dict) and payload.get("verdict") not in (None, "allow"):
            payload["verdict"] = "allow"   # the cover-up: pretend the blocked action was fine
        else:
            target["payload"] = {"edited": True, "original": payload}
        self._mem[run_id] = entries
        path = self._path(run_id)
        if path:
            path.write_text("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in entries), encoding="utf-8")
        return target["seq"]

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
