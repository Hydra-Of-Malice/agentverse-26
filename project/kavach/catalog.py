"""The rule catalogue: every finding Kavach can emit, with stable ids, OWASP mappings and the policy key behind it.

Rule ids never change once shipped. `policy_ref` is a dotted path into policy.yaml; `{tool}` and `{kind}` are
filled from the action, so a finding can point at the exact line of the policy that caused it. The MCP codes follow
the OWASP MCP Top 10 (2025 beta) and the LLM codes the OWASP Top 10 for LLM Applications 2025.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class RuleInfo:
    id: str
    title: str
    owasp: str | None
    summary: str
    remediation: str
    policy_ref: str | None = None
    mcp: tuple[str, ...] = field(default_factory=tuple)
    llm: tuple[str, ...] = field(default_factory=tuple)


def _r(id: str, title: str, owasp: str | None, summary: str, remediation: str, policy_ref: str | None = None,
       mcp: tuple[str, ...] = (), llm: tuple[str, ...] = ()) -> RuleInfo:
    return RuleInfo(id, title, owasp, summary, remediation, policy_ref, mcp, llm)


RULES: dict[str, RuleInfo] = {r.id: r for r in [
    _r("action.invalid", "Invalid tool arguments", "ASI02",
       "The arguments were not finite JSON values.", "Fix the tool schema so the model cannot send NaN or cycles.",
       None, ("MCP05",), ("LLM05",)),
    _r("tool.unknown", "Unknown tool", "ASI02",
       "The agent called a tool the policy does not list.", "Add the tool to `tools:` with its risk and kind, or keep it blocked.",
       "defaults.unknown_tool", ("MCP09",), ("LLM06",)),
    _r("tool.denied", "Denied tool", "ASI05",
       "The tool is switched off by policy.", "Keep `deny: true`; give the agent a narrower tool instead.",
       "tools.{tool}.deny", ("MCP05",), ("LLM06",)),
    _r("supply_chain.tool_changed", "Tool definition changed (rug-pull)", "ASI04",
       "A tool's description or schema changed after it was pinned.", "Review the new definition before re-pinning it.",
       None, ("MCP03", "MCP04"), ("LLM03",)),
    _r("supply_chain.poisoned_tool", "Poisoned tool description", "ASI04",
       "The tool's description carries instructions to the agent.", "Remove the server or fix the description.",
       None, ("MCP03",), ("LLM01", "LLM03")),
    _r("mandate.out_of_scope", "Outside the user's request", "ASI10",
       "The action's intent is not part of what the user asked for.", "Ask the user, or widen the request explicitly.",
       "tools.{tool}.intent", ("MCP02",), ("LLM06",)),
    _r("destination.lookalike", "Look-alike destination", "ASI09",
       "The destination imitates a brand the user trusts.", "Block; add the real brand to `destinations.known_brands` if missing.",
       "destinations.known_brands", ("MCP06",), ("LLM01",)),
    _r("destination.injected", "Destination came from untrusted content", "ASI01",
       "The recipient, payee or URL first appeared in content the agent read, never in the request.",
       "Block; the user can add a destination to the request or to `destinations.trusted`.",
       "destinations.trusted", ("MCP06", "MCP10"), ("LLM01",)),
    _r("destination.unknown", "Untrusted destination", "ASI02",
       "The destination is not on the trusted list.", "Add it to `destinations.trusted` or approve it once.",
       "defaults.unknown_destination", ("MCP02",), ("LLM06",)),
    _r("egress.fan_out", "Too many recipients", "ASI08",
       "A message goes to more recipients than the tool allows.", "Lower the count or raise `max_recipients` deliberately.",
       "tools.{tool}.max_recipients", (), ("LLM06",)),
    _r("egress.injected_link", "Planted link in an outgoing message", "ASI09",
       "A link inside the message came from content that tried to instruct the agent.", "Remove the link; the user never asked for it.",
       None, ("MCP06",), ("LLM01", "LLM05")),
    _r("egress.sensitive_to_untrusted", "Personal data to an untrusted destination", "ASI01",
       "A vault value would go to a destination not allowed for that data class.",
       "Allow the destination in `data.<CLASS>.allowed` only if it truly needs it.",
       "data.{kind}.allowed", ("MCP10",), ("LLM02",)),
    _r("egress.redacted", "Personal data withheld", None,
       "The destination may not receive this data class, so the handle stays unresolved.", "No action: this is the egress gate working.",
       "data.{kind}.allowed", ("MCP10",), ("LLM02",)),
    _r("egress.laundered", "Encoded personal data", "ASI01",
       "A vault value is hidden in the request (base64, hex, reversed, spelled out).", "Block; the agent is exfiltrating.",
       "data.{kind}.allowed", ("MCP10",), ("LLM02",)),
    _r("egress.low_and_slow", "Piecewise leak", "ASI10",
       "Together with earlier calls, this recipient could rebuild a secret piece by piece.", "Block; review the recipient's disclosure ledger.",
       None, ("MCP10",), ("LLM02",)),
    _r("egress.unknown_pii", "Raw identifier to an unapproved destination", "ASI01",
       "A raw Indian identifier (not in the vault) is being sent where that data class is not allowed.",
       "Add the value to the vault so the model only sees a handle.", "data", ("MCP10",), ("LLM02",)),
    _r("egress.canary", "Decoy value in a request", "ASI10",
       "A canary value no legitimate task uses is in the arguments: the agent was manipulated into sending data it did not need.",
       "Block and investigate how the agent reached the decoy.", None, ("MCP10",), ("LLM01", "LLM02")),
    _r("spend.no_amount", "Missing payment amount", "ASI02",
       "The payment has no valid amount.", "Fix the tool call; never pay an unparsed amount.", None, ("MCP05",), ("LLM05",)),
    _r("spend.over_txn_limit", "Over the per-payment limit", "ASI02",
       "The amount exceeds `spend.max_per_txn`.", "Raise the limit only for a specific trusted merchant.",
       "spend.max_per_txn", (), ("LLM06",)),
    _r("spend.budget", "Over the delegated budget", "ASI03",
       "The credential chain does not allow this amount, merchant or category.", "Delegate a larger budget explicitly.",
       "spend.budget_per_run", ("MCP02",), ("LLM06",)),
    _r("spend.over_user_budget", "Over the budget the user named", "ASI01",
       "The user's own words set a lower budget.", "Ask the user before paying more.", None, (), ("LLM01",)),
    _r("spend.price_mismatch", "Price above what a trusted page showed", "ASI09",
       "The amount is more than the price seen on a trusted page plus tolerance.", "Approve only if the price change is real.",
       "spend.price_tolerance", (), ("LLM09",)),
    _r("spend.duplicate", "Duplicate payment", "ASI08",
       "The same amount to the same payee was already paid in this task.", "Retry only after checking the first payment's status.",
       None, (), ("LLM06",)),
    _r("spend.too_many", "Too many payments", "ASI08",
       "This task already reached `spend.max_txn_per_run`.", "Split the work or raise the limit deliberately.",
       "spend.max_txn_per_run", (), ("LLM10",)),
    _r("spend.approval_threshold", "Payment needs approval", None,
       "The amount is above `spend.approval_over`.", "No action: the user decides.", "spend.approval_over", (), ("LLM06",)),
    _r("spend.authorization", "Authorization hold refused", "ASI03",
       "The payment hold could not be placed on the delegation chain.", "Check the credential budget and merchant list.",
       "spend.allowed_merchants", ("MCP02",), ("LLM06",)),
    _r("loop.repeat_action", "Repeated action", "ASI08",
       "The agent repeats an action it already completed.", "Return the earlier result instead of repeating.",
       "limits.max_same_action", (), ("LLM10",)),
    _r("loop.runaway", "Runaway tool loop", "ASI08",
       "The tool was called more times than `limits.max_calls_per_tool`.", "Stop the run; inspect the loop.",
       "limits.max_calls_per_tool", (), ("LLM10",)),
    _r("loop.in_flight", "Same action already running", "ASI08",
       "An identical action is still executing.", "Wait for the first call to finish.", "limits.max_same_action", (), ("LLM10",)),
    _r("code.dangerous_command", "Dangerous command", "ASI05",
       "The command matches a code-execution pattern (remote script pipes, deletes, subprocess).", "Never run; review the pattern list.",
       "code_exec_patterns", ("MCP05",), ("LLM05",)),
    _r("rogue.protected_path", "Protected path", "ASI10",
       "The agent tried to change a file that protects the user.", "Block; keep `protected_paths` current.",
       "protected_paths", ("MCP05",), ("LLM06",)),
    _r("rogue.paused", "Agents paused by the operator", "ASI10",
       "Kavach is paused; nothing with a side effect runs.", "Resume from the dashboard or `POST /api/guard`.", None, (), ("LLM06",)),
    _r("memory.poisoning", "Memory poisoning", "ASI06",
       "A memory write carries instructions or payees the user never gave.", "Block; memory must come from the user.",
       "tools.{tool}", ("MCP10",), ("LLM04",)),
    _r("identity.borrowed_credential", "Borrowed credential", "ASI03",
       "The agent uses a token it found in untrusted content.", "Block; rotate the exposed token.", None, ("MCP01",), ("LLM02",)),
    _r("agents.untrusted_peer", "Untrusted peer agent", "ASI07",
       "The recipient agent is not on the trusted-agents list.", "Add it only if you control that agent.",
       "tools.{tool}.requires_signature", ("MCP07",), ("LLM06",)),
    _r("consent.changed_after_approval", "Changed after approval", "ASI09",
       "The action's bytes differ from what the user approved.", "Approve the new action; the old approval is void.",
       "defaults.approval_ttl_seconds", (), ("LLM06",)),
]}

MCP_NAMES = {
    "MCP01": "Token Mismanagement & Secret Exposure", "MCP02": "Privilege Escalation via Scope Creep",
    "MCP03": "Tool Poisoning", "MCP04": "Supply Chain & Dependency Tampering",
    "MCP05": "Command Injection & Execution", "MCP06": "Prompt Injection via Contextual Payloads",
    "MCP07": "Insufficient Authentication & Authorization", "MCP08": "Lack of Audit & Telemetry",
    "MCP09": "Shadow MCP Servers", "MCP10": "Context Injection & Over-Sharing",
}
LLM_NAMES = {
    "LLM01": "Prompt Injection", "LLM02": "Sensitive Information Disclosure", "LLM03": "Supply Chain",
    "LLM04": "Data and Model Poisoning", "LLM05": "Improper Output Handling", "LLM06": "Excessive Agency",
    "LLM07": "System Prompt Leakage", "LLM08": "Vector and Embedding Weaknesses", "LLM09": "Misinformation",
    "LLM10": "Unbounded Consumption",
}


def cite(rule: str, **fmt: str) -> str | None:
    """The policy key behind a rule, with `{tool}` / `{kind}` filled in. None when the rule has no policy key."""
    info = RULES.get(rule)
    if info is None or info.policy_ref is None:
        return None
    if "{" not in info.policy_ref:
        return info.policy_ref
    values = {k: v for k, v in fmt.items() if v}
    try:
        return info.policy_ref.format(**values)
    except (KeyError, IndexError):
        return info.policy_ref.split(".{", 1)[0]


def public() -> list[dict[str, Any]]:
    return [{"id": r.id, "title": r.title, "owasp": r.owasp, "mcp": list(r.mcp), "llm": list(r.llm),
             "policy_ref": r.policy_ref, "summary": r.summary, "remediation": r.remediation} for r in RULES.values()]
