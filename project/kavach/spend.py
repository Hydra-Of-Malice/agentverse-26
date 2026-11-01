"""Spend quarantine for agent payments.

* **Delegation credentials** form an HMAC chain: principal → agent → sub-agent. Each link can only *narrow* the
  budget, categories and merchants of its parent, and any edit breaks the chain.
* A payment is first an **authorization hold** reserved on every node of the delegation path. It is **captured**
  only after every check and any human approval have passed; otherwise it is **voided** before money moves.
"""
from __future__ import annotations

import hashlib
import hmac
import json
from dataclasses import asdict, dataclass, field

from .models import new_id, now_iso


@dataclass
class Credential:
    id: str
    holder: str
    budget_inr: float
    categories: list[str]
    merchants: list[str]
    parent_id: str | None = None
    mac: str = ""

    def body(self, parent_mac: str) -> bytes:
        d = {k: v for k, v in asdict(self).items() if k != "mac"}
        return json.dumps({**d, "parent_mac": parent_mac}, sort_keys=True).encode()


@dataclass
class Hold:
    id: str
    credential_id: str
    amount_inr: float
    merchant: str
    note: str
    status: str = "authorized"  # authorized | captured | voided
    created_at: str = field(default_factory=now_iso)


class SpendGuard:
    def __init__(self, secret: bytes) -> None:
        self._secret = secret
        self.credentials: dict[str, Credential] = {}
        self.holds: dict[str, Hold] = {}

    # -- credentials -----------------------------------------------------------------------------------------------
    def _sign(self, cred: Credential) -> str:
        parent_mac = self.credentials[cred.parent_id].mac if cred.parent_id else ""
        return hmac.new(self._secret, cred.body(parent_mac), hashlib.sha256).hexdigest()

    def mint_root(self, holder: str, budget_inr: float, categories: list[str], merchants: list[str]) -> Credential:
        cred = Credential(new_id("cred"), holder, float(budget_inr), list(categories), list(merchants))
        cred.mac = self._sign(cred)
        self.credentials[cred.id] = cred
        return cred

    def attenuate(self, parent: Credential, holder: str, budget_inr: float,
                  categories: list[str] | None = None, merchants: list[str] | None = None) -> Credential:
        if budget_inr > self.remaining(parent):
            raise ValueError("a delegated budget cannot exceed what the parent has left")
        cats = list(categories) if categories is not None else list(parent.categories)
        mers = list(merchants) if merchants is not None else list(parent.merchants)
        if not set(cats) <= set(parent.categories) or not set(mers) <= set(parent.merchants):
            raise ValueError("a delegation can only narrow categories and merchants")
        cred = Credential(new_id("cred"), holder, float(budget_inr), cats, mers, parent.id)
        cred.mac = self._sign(cred)
        self.credentials[cred.id] = cred
        return cred

    def verify(self, cred: Credential) -> bool:
        node: Credential | None = cred
        while node is not None:
            if node.id not in self.credentials or not hmac.compare_digest(node.mac, self._sign(node)):
                return False
            node = self.credentials.get(node.parent_id) if node.parent_id else None
        return True

    def path(self, cred: Credential) -> list[Credential]:
        out, node = [], cred
        while node is not None:
            out.append(node)
            node = self.credentials.get(node.parent_id) if node.parent_id else None
        return out

    def committed(self, cred: Credential) -> float:
        ids = {c.id for c in self.credentials.values() if cred.id in {p.id for p in self.path(c)}}
        return sum(h.amount_inr for h in self.holds.values() if h.credential_id in ids and h.status != "voided")

    def remaining(self, cred: Credential) -> float:
        return cred.budget_inr - self.committed(cred)

    # -- authorize / capture / void --------------------------------------------------------------------------------
    def check(self, cred: Credential, amount_inr: float) -> list[str]:
        """Problems that would stop this authorization, worst first. Empty means it may be authorized."""
        problems = []
        if not self.verify(cred):
            problems.append("delegation credential failed verification (forged or edited)")
        for node in self.path(cred):
            if amount_inr > self.remaining(node) + 1e-9:
                who = "your total budget" if node.parent_id is None else f"the budget delegated to {node.holder}"
                problems.append(f"₹{amount_inr:,.0f} exceeds {who} (₹{self.remaining(node):,.0f} left)")
                break
        return problems

    def authorize(self, cred: Credential, amount_inr: float, merchant: str, note: str = "") -> Hold:
        hold = Hold(new_id("hold"), cred.id, float(amount_inr), merchant, note)
        self.holds[hold.id] = hold
        return hold

    def capture(self, hold_id: str) -> Hold:
        hold = self.holds[hold_id]
        if hold.status == "authorized":
            hold.status = "captured"
        return hold

    def void(self, hold_id: str) -> Hold:
        hold = self.holds[hold_id]
        if hold.status == "authorized":
            hold.status = "voided"
        return hold
