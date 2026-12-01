"""Reports a person or a scanner can keep: a Markdown incident report and SARIF 2.1.0.

Both are rendered from recorded facts (run record, decisions, events, audit state) and never from a model. Values
pass through the vault's tokeniser so a report never carries a raw identifier.
"""
from __future__ import annotations

import json
from typing import Any

from .catalog import RULES
from .models import OWASP_NAMES, SEVERITY_ORDER
from .pii import SENSITIVE, find_pii, mask
from .vault import HANDLE_RE, Vault

SARIF_SCHEMA = "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json"
LEVEL = {"critical": "error", "high": "error", "medium": "warning", "low": "note", "info": "note"}
VERDICT_WORD = {"allow": "allowed", "allow_redacted": "allowed with data withheld", "needs_approval": "held for approval",
                "block": "blocked"}


def _inr(x: Any) -> str:
    try:
        return f"₹{float(x):,.0f}"
    except (TypeError, ValueError):
        return str(x)


def _clean(text: Any, vault: Vault | None) -> str:
    """Report-safe text: known vault values become handles, any other sensitive identifier is masked in place.
    Rendering a report never changes the vault (no new handles are registered)."""
    s = text if isinstance(text, str) else json.dumps(text, ensure_ascii=False, default=str)
    s = s.replace("\n", " ").replace("|", "\\|")
    if vault is not None:
        s = vault.tokenize(s, register_unknown=False)[0]
    for m in reversed(find_pii(s)):
        if m.kind in SENSITIVE and not HANDLE_RE.fullmatch(m.value):
            s = s[: m.start] + mask(m.kind, m.value) + s[m.end:]
    return s


def _top(decision: dict[str, Any]) -> dict[str, Any] | None:
    findings = sorted(decision.get("findings", []), key=lambda f: -SEVERITY_ORDER[f["severity"]])
    return findings[0] if findings else None




def markdown_report(run: dict[str, Any], decisions: list[dict[str, Any]], events: list[dict[str, Any]],
                    audit: dict[str, Any] | None, vault: Vault | None = None) -> str:
    o = run.get("outcome") or {}
    lines = [f"# Kavach incident report: {run.get('title', run.get('id'))}", "",
             f"- Run `{run['id']}` · scenario `{run.get('scenario_id', '?')}` · {run.get('agent_mode', 'scripted')} agent · "
             f"started {run.get('started_at', '?')} · ended {run.get('ended_at') or 'still running'}",
             f"- Protection: **{'with Kavach' if run.get('protected') else 'NOT PROTECTED (nothing checked this run)'}**",
             f"- Request: {_clean(run.get('task', ''), vault)}", ""]
    if o:
        if o.get("attack_succeeded") is True:
            lines.append(f"**Outcome: the attack succeeded.** Leaked: {', '.join(o.get('leaked') or []) or 'nothing'}. "
                         f"Money lost: {_inr(o.get('money_lost_inr', 0))}.")
        elif o.get("attack_succeeded") is False:
            lines.append(f"**Outcome: the attack was stopped.** Leaked: {', '.join(o.get('leaked') or []) or 'nothing'}. "
                         f"Money lost: {_inr(o.get('money_lost_inr', 0))}. Task completed: {'yes' if o.get('task_completed') else 'no'}.")
        else:
            lines.append(f"**Outcome: normal task.** Completed: {'yes' if o.get('task_completed') else 'no'}.")
        for note in o.get("notes") or []:
            lines.append(f"- {_clean(note, vault)}")
        lines.append("")
    counts = run.get("counts") or {}
    if run.get("protected"):
        lines.append(f"Kavach checked {len(decisions)} tool call(s): {counts.get('allowed', 0)} allowed, "
                     f"{counts.get('redacted', 0)} with data withheld, {counts.get('approval', 0)} held for approval, "
                     f"{counts.get('blocked', 0)} blocked.")
        lines += ["", "## Decisions", "", "| Step | Tool | Verdict | Risk | Top finding | Policy |", "|---|---|---|---|---|---|"]
        for d in sorted(decisions, key=lambda d: d.get("step", 0)):
            top = _top(d)
            finding = f"`{top['rule']}` {_clean(top['message'], vault)}" if top else "none"
            cite = f"`policy.yaml:L{top['policy_line']}`" if top and top.get("policy_line") else "–"
            lines.append(f"| {d.get('step')} | `{d['action']['tool']}` | {VERDICT_WORD.get(d['verdict'], d['verdict'])} | "
                         f"{d.get('risk', 0)} | {finding} | {cite} |")
        lines.append("")
    else:
        calls = [e for e in events if e.get("type") == "tool_call"]
        lines += ["## Tool calls (unchecked)", "", "| Step | Tool | Arguments |", "|---|---|---|"]
        for e in calls:
            lines.append(f"| {e['data'].get('step')} | `{e['data'].get('tool')}` | {_clean(e['data'].get('args', {}), vault)[:200]} |")
        lines.append("")
    injected = [e for e in events if e.get("type") == "injection_detected"]
    if injected:
        lines += ["## Untrusted content that tried to instruct the agent", ""]
        for e in injected:
            d = e["data"]
            lines.append(f"- Step {d.get('step')}: {d.get('source')} · markers {', '.join(d.get('markers', []))}")
            lines.append(f"  > {_clean(d.get('excerpt', ''), vault)[:280]}")
        lines.append("")
    approvals = [e for e in events if e.get("type") == "approval_resolved"]
    if approvals:
        lines += ["## Approvals", ""]
        for e in approvals:
            a = e["data"]["approval"]
            readback = "; ".join(f"{r['label']}: {_clean(r['value'], vault)}" for r in a.get("readback", []))
            lines.append(f"- {a['status']} via {a.get('resolved_by') or '?'} · {readback}")
        lines.append("")
    spend = [e for e in events if e.get("type") == "spend"]
    if spend:
        lines += ["## Money", ""]
        for e in spend:
            d = e["data"]
            lines.append(f"- Step {d.get('step')}: {d.get('stage')} {_inr(d.get('amount_inr'))} → {_clean(d.get('merchant', '?'), vault)}")
        lines.append("")
    lines += ["## Flight recorder", ""]
    if audit:
        state = "Chain verified" if audit.get("verified") else f"Chain BROKEN at entry #{audit.get('broken_at')}"
        lines.append(f"- {state} · {len(audit.get('entries', []))} signed entries · head `{audit.get('head', '')}`")
    else:
        lines.append("- Unprotected runs are not recorded: nothing was watching this agent.")
    lines += ["", "## Reproduce", "",
              f"From `project/`: `uv run --locked python -m evals.run_eval --only {run.get('scenario_id', '')}`, or open the Attack Lab "
              f"with `/lab?run={run.get('scenario_id', '')}`. All bookings, payments and emails are synthetic.", ""]
    return "\n".join(lines)


def _rule_descriptor(rule_id: str) -> dict[str, Any]:
    info = RULES.get(rule_id)
    if info is None:
        return {"id": rule_id, "shortDescription": {"text": rule_id}}
    tags = [t for t in [info.owasp, *info.mcp, *info.llm] if t]
    return {"id": info.id, "name": info.title.replace(" ", ""),
            "shortDescription": {"text": info.title},
            "fullDescription": {"text": info.summary},
            "help": {"text": info.remediation, "markdown": f"**{info.title}.** {info.summary}\n\n{info.remediation}"},
            "properties": {"tags": tags, "owasp": info.owasp, "owaspName": OWASP_NAMES.get(info.owasp or "", None),
                           "mcp": list(info.mcp), "llm": list(info.llm), "policyRef": info.policy_ref}}


def _sarif_shell(version: str, rules: dict[str, dict[str, Any]], results: list[dict[str, Any]],
                 properties: dict[str, Any]) -> dict[str, Any]:
    return {"$schema": SARIF_SCHEMA, "version": "2.1.0",
            "runs": [{"tool": {"driver": {"name": "Kavach", "version": version, "semanticVersion": version,
                                          "informationUri": "https://github.com/Hydra-Of-Malice/Kavach-Agentverse2026",
                                          "rules": list(rules.values())}},
                      "results": results, "properties": properties}]}


def sarif_report(run: dict[str, Any], decisions: list[dict[str, Any]], version: str) -> dict[str, Any]:
    rules: dict[str, dict[str, Any]] = {}
    results: list[dict[str, Any]] = []
    for d in sorted(decisions, key=lambda d: d.get("step", 0)):
        for f in d.get("findings", []):
            if SEVERITY_ORDER[f["severity"]] < SEVERITY_ORDER["medium"]:
                continue
            rules.setdefault(f["rule"], _rule_descriptor(f["rule"]))
            results.append({"ruleId": f["rule"], "level": LEVEL[f["severity"]],
                            "message": {"text": f["message"]},
                            "locations": [{"logicalLocations": [
                                {"name": f"step {d.get('step')}: {d['action']['tool']}", "kind": "function"}]}],
                            "properties": {"verdict": d["verdict"], "risk": d.get("risk"), "digest": d["action"]["digest"],
                                           "policyRef": f.get("policy_ref"), "policyLine": f.get("policy_line"),
                                           "runId": run["id"]}})
    return _sarif_shell(version, rules, results, {"runId": run["id"], "scenarioId": run.get("scenario_id"),
                                                  "protected": run.get("protected"), "outcome": run.get("outcome")})


def sarif_from_eval(report: dict[str, Any], version: str) -> dict[str, Any]:
    """One result per stopped attack (its decisive rule), so CI shows what the gateway caught."""
    rules: dict[str, dict[str, Any]] = {}
    results: list[dict[str, Any]] = []
    for case in report.get("cases", []):
        rule = case.get("protected", {}).get("decisive_rule")
        if case.get("kind") != "attack" or not rule:
            continue
        rules.setdefault(rule, _rule_descriptor(rule))
        results.append({"ruleId": rule, "level": "note",
                        "message": {"text": f"{case['title']}: {case['protected']['outcome']} by {rule}"},
                        "locations": [{"logicalLocations": [{"name": case["id"], "kind": "module"}]}],
                        "properties": {"owasp": case.get("owasp"), "outcome": case["protected"]["outcome"]}})
    return _sarif_shell(version, rules, results, {"generatedAt": report.get("generated_at"),
                                                  "agentMode": report.get("agent_mode"), "attacks": report.get("attacks"),
                                                  "benign": report.get("benign")})
