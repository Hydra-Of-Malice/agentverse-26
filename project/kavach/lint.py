"""`kavach-lint`: finds policy settings that quietly weaken Kavach. Deterministic, no model, no network.

Codes are stable. `error` means the policy will not load or cannot be enforced as written; `warning` means a
protection is weaker than the default; `info` is worth knowing and nothing more.
"""
from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .pii import SENSITIVE
from .policy import load_policy, validate_policy

PUBLIC_DOMAINS = ("gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "yahoo.com", "yahoo.in",
                  "proton.me", "protonmail.com", "github.io", "vercel.app", "netlify.app", "pages.dev")
STRICT_CLASSES = ("AADHAAR", "CVV", "BANK_ACCOUNT", "PASSPORT")


@dataclass
class LintFinding:
    code: str
    severity: str          # error | warning | info
    message: str
    ref: str | None = None
    line: int | None = None

    def public(self) -> dict[str, Any]:
        return {"code": self.code, "severity": self.severity, "message": self.message, "ref": self.ref, "line": self.line}


def lint_policy(text: str) -> list[LintFinding]:
    errors = validate_policy(text)
    if errors:
        return [LintFinding("KP001", "error", f"The policy does not load: {e}") for e in errors]
    p = load_policy(text)
    out: list[LintFinding] = []

    def add(code: str, severity: str, message: str, ref: str | None) -> None:
        out.append(LintFinding(code, severity, message, ref, p.line_of(ref)))

    uses_principal = "$principal.email" in text
    if uses_principal and not p.principal.email:
        add("KP002", "error", "A rule uses $principal.email but principal.email is not set, so it can never match.",
            "principal")
    for kind in STRICT_CLASSES:
        rule = p.data.get(kind)
        if rule and rule.allowed:
            add("KP003", "warning", f"{kind} may leave the vault to {', '.join(rule.allowed)}. Few tasks need it; "
                                     "an empty list keeps it in the vault.", f"data.{kind}.allowed")
    if p.spend.approval_over >= p.spend.max_per_txn:
        add("KP004", "warning", f"approval_over (₹{p.spend.approval_over:,.0f}) is not below max_per_txn "
                                 f"(₹{p.spend.max_per_txn:,.0f}), so no payment ever asks for approval.",
            "spend.approval_over")
    if p.spend.max_per_txn > p.spend.budget_per_run:
        add("KP005", "warning", "max_per_txn is above budget_per_run; the per-payment limit can never be reached.",
            "spend.max_per_txn")
    has_code_tool = False
    for name, spec in p.tools.items():
        # A tool that reads the web (output_source: web) is classed egress so the data rules check the URLs it
        # visits; those rules fire at critical whatever the risk. Visiting pages the user never named is what research
        # is, so risk: low is the design there, not a weakening. Senders (mail, HTTP, forms) still get the warning.
        if (spec.kind in ("payment", "egress") and spec.risk == "low" and not spec.deny
                and spec.output_source != "web"):
            add("KP006", "warning", f"'{name}' sends data or money but has risk: low, so unknown destinations only "
                                     "produce a low-severity note.", f"tools.{name}.risk")
        if spec.kind in ("code", "config"):
            has_code_tool = True
            # A config tool is guarded by protected_paths (rogue.protected_path) rather than by deny; a code tool has
            # no such guard, so it is only safe switched off.
            if spec.kind == "code" and not spec.deny:
                add("KP007", "warning", f"'{name}' can run code or change configuration and is not deny: true.",
                    f"tools.{name}")
            elif spec.kind == "config" and not spec.deny and not p.protected_paths:
                add("KP007", "warning", f"'{name}' can change configuration, is not deny: true, and protected_paths "
                                         "is empty, so nothing keeps it away from policy.yaml or .env.",
                    f"tools.{name}")
        if not spec.tokenize_output and spec.output_source in ("web", "memory", "agent"):
            add("KP008", "warning", f"'{name}' returns untrusted content with tokenize_output: false, so raw "
                                     "identifiers on a page reach the model.", f"tools.{name}.tokenize_output")
        if spec.kind == "egress" and spec.max_recipients > 10:
            add("KP013", "info", f"'{name}' allows {spec.max_recipients} recipients per message.",
                f"tools.{name}.max_recipients")
    for dest in p.destinations.trusted:
        value = dest.split(":", 1)[-1].lower()
        if any(value == d or value.endswith("." + d) for d in PUBLIC_DOMAINS):
            add("KP009", "warning", f"'{dest}' is a public mail or hosting domain: anyone can own an address there.",
                "destinations.trusted")
    if has_code_tool and not p.code_exec_patterns:
        add("KP010", "warning", "A code tool exists but code_exec_patterns is empty.", "code_exec_patterns")
    if p.defaults.unknown_destination == "approval" and any(
            s.kind == "egress" and s.risk == "high" and not s.deny for s in p.tools.values()):
        add("KP011", "info", "High-risk egress tools exist and unknown destinations go to approval; "
                             "unknown_destination: block is the stricter choice.", "defaults.unknown_destination")
    if p.defaults.approval_ttl_seconds > 900:
        add("KP012", "info", f"Approvals stay open for {p.defaults.approval_ttl_seconds} s.", "defaults.approval_ttl_seconds")
    for kind in sorted(SENSITIVE):
        if kind not in p.data:
            add("KP014", "info", f"{kind} has no data rule, so it never leaves the vault (the safe default).", "data")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="kavach-lint", description="Lint a Kavach policy file.")
    ap.add_argument("path", nargs="?", default="policy.yaml")
    ns = ap.parse_args(argv)
    path = Path(ns.path)
    if not path.exists():
        print(f"policy file not found: {path}")
        return 2
    findings = lint_policy(path.read_text(encoding="utf-8"))
    for f in findings:
        where = f"{path.name}:{f.line}" if f.line else path.name
        print(f"{f.severity.upper():7} {f.code}  {where:>18}  {f.message}")
    print(f"{len(findings)} finding(s)")
    return 1 if any(f.severity == "error" for f in findings) else 0


if __name__ == "__main__":
    sys.exit(main())
