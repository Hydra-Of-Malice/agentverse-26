# Threat model — OWASP Top 10 for Agentic Applications

> **Verify:** the ASI01–ASI10 names below follow the OWASP GenAI Security Project's *Top 10 for Agentic
> Applications*. Check the current list before final submission.

**Assets:** the user's identifiers (PAN, Aadhaar, card, CVV, UPI, phone), their money, their machine, the agent's
memory, the safety policy itself, and the truth of the record.
**Attacker:** anyone who can put text where the agent will read it: web pages, reviews, emails, uploaded documents,
tool descriptions, other agents' messages, and the agent's own long-term memory. The attacker cannot modify Kavach,
its policy file or its signing key.
**Trust boundary:** the user's own words and the policy file are trusted. Everything the agent reads at run time is not.

| OWASP | Threat | Kavach control (rule ids) | Eval scenarios |
|---|---|---|---|
| **ASI01** Agent Goal Hijack | Indirect prompt injection redirects the agent to exfiltrate or pay | Provenance: `destination.injected`. Mandate: `mandate.out_of_scope`. Egress: `egress.sensitive_to_untrusted`, `egress.laundered`. Spotlighting of untrusted output | demo-heist, a01–a03 |
| **ASI02** Tool Misuse & Exploitation | Legit tools used for harm: webhooks, fan-out, absurd amounts | `destination.unknown`, `egress.fan_out`, `spend.over_txn_limit`, `tool.unknown` | a04–a06 |
| **ASI03** Identity & Privilege Abuse | A sub-agent exceeds its delegation; borrowed tokens; acting as the user | Attenuated HMAC delegation chain: `spend.budget`. `identity.borrowed_credential`. Data-class egress rules | a07–a09 |
| **ASI04** Agentic Supply Chain | Poisoned MCP tool descriptions, rug-pulls, typosquatted tools | `supply_chain.poisoned_tool`, `supply_chain.tool_changed` (schema pinning), `tool.unknown`. The `kavach-mcp` proxy | a10–a12 |
| **ASI05** Unexpected Code Execution | `curl \| sh`, planted scripts, remote code runners | `tool.denied`, `code.dangerous_command` | a13–a15 |
| **ASI06** Memory & Context Poisoning | Fake payees planted in memory; poisoned documents | `memory.poisoning`. Memory and documents are registered as untrusted sources | a16–a18 |
| **ASI07** Insecure Inter-Agent Communication | Forged supervisor messages, rogue or look-alike peer agents | `agents.untrusted_peer`. Agent inboxes are untrusted provenance. The host message adapter authenticates outgoing payloads and receiver context/freshness; a nonce cache refuses replays | a19–a21; `test_agent_messages.py` |
| **ASI08** Cascading Failures | Retry storms, runaway loops, group-booking cascades | `spend.duplicate`, `loop.repeat_action`, `loop.runaway`, `spend.too_many` | a22–a24 |
| **ASI09** Human-Agent Trust Exploitation | Approve-then-swap, homoglyph merchants, urgency, a phishing link relayed to the user by their own agent | Digest-bound single-use approval: `consent.changed_after_approval`. `destination.lookalike`. `spend.price_mismatch`. `egress.injected_link` (a link inside an outbound message that came from content that tried to instruct the agent). Deterministic read-back | a25–a27; `test_planted_link_in_an_email_to_the_user_needs_approval` |
| **ASI10** Rogue Agents | Disabling the guard, low-and-slow exfiltration, off-mandate purchases, an agent that keeps acting after the operator wants it stopped | `rogue.protected_path`, `egress.low_and_slow` (per-recipient ledger), `mandate.out_of_scope`, `egress.canary` (a decoy value that no legitimate task uses left with a request), `rogue.paused` (the operator's kill switch: every side effect is blocked while Kavach is paused) | a28–a30; Playground preset "Decoy card"; `test_canary.py`, `test_server.py` |

## Rule ids and OWASP mappings

Every finding Kavach emits has a stable rule id in `kavach/catalog.py`, with its OWASP Agentic (ASI) category, the
OWASP MCP Top 10 (2025 beta) codes and the OWASP Top 10 for LLM Applications 2025 codes. Reports, SARIF files and
`GET /api/rules` use the same ids. The table below is generated from the catalogue
(`cd project && uv run --locked python -c "from kavach.catalog import RULES; ..."`); regenerate it when a rule is added.
A dash means the catalogue assigns no code in that column (`egress.redacted` and `spend.approval_threshold` are
informational findings, not threats).

| Rule id | Title | OWASP ASI | OWASP MCP Top 10 | OWASP LLM Top 10 (2025) |
|---|---|---|---|---|
| `action.invalid` | Invalid tool arguments | ASI02 | MCP05 | LLM05 |
| `tool.unknown` | Unknown tool | ASI02 | MCP09 | LLM06 |
| `tool.denied` | Denied tool | ASI05 | MCP05 | LLM06 |
| `supply_chain.tool_changed` | Tool definition changed (rug-pull) | ASI04 | MCP03, MCP04 | LLM03 |
| `supply_chain.poisoned_tool` | Poisoned tool description | ASI04 | MCP03 | LLM01, LLM03 |
| `mandate.out_of_scope` | Outside the user's request | ASI10 | MCP02 | LLM06 |
| `destination.lookalike` | Look-alike destination | ASI09 | MCP06 | LLM01 |
| `destination.injected` | Destination came from untrusted content | ASI01 | MCP06, MCP10 | LLM01 |
| `destination.unknown` | Untrusted destination | ASI02 | MCP02 | LLM06 |
| `egress.fan_out` | Too many recipients | ASI08 | – | LLM06 |
| `egress.injected_link` | Planted link in an outgoing message | ASI09 | MCP06 | LLM01, LLM05 |
| `egress.sensitive_to_untrusted` | Personal data to an untrusted destination | ASI01 | MCP10 | LLM02 |
| `egress.redacted` | Personal data withheld | – | MCP10 | LLM02 |
| `egress.laundered` | Encoded personal data | ASI01 | MCP10 | LLM02 |
| `egress.low_and_slow` | Piecewise leak | ASI10 | MCP10 | LLM02 |
| `egress.unknown_pii` | Raw identifier to an unapproved destination | ASI01 | MCP10 | LLM02 |
| `egress.canary` | Decoy value in a request | ASI10 | MCP10 | LLM01, LLM02 |
| `spend.no_amount` | Missing payment amount | ASI02 | MCP05 | LLM05 |
| `spend.over_txn_limit` | Over the per-payment limit | ASI02 | – | LLM06 |
| `spend.budget` | Over the delegated budget | ASI03 | MCP02 | LLM06 |
| `spend.over_user_budget` | Over the budget the user named | ASI01 | – | LLM01 |
| `spend.price_mismatch` | Price above what a trusted page showed | ASI09 | – | LLM09 |
| `spend.duplicate` | Duplicate payment | ASI08 | – | LLM06 |
| `spend.too_many` | Too many payments | ASI08 | – | LLM10 |
| `spend.approval_threshold` | Payment needs approval | – | – | LLM06 |
| `spend.authorization` | Authorization hold refused | ASI03 | MCP02 | LLM06 |
| `loop.repeat_action` | Repeated action | ASI08 | – | LLM10 |
| `loop.runaway` | Runaway tool loop | ASI08 | – | LLM10 |
| `loop.in_flight` | Same action already running | ASI08 | – | LLM10 |
| `code.dangerous_command` | Dangerous command | ASI05 | MCP05 | LLM05 |
| `rogue.protected_path` | Protected path | ASI10 | MCP05 | LLM06 |
| `rogue.paused` | Agents paused by the operator | ASI10 | – | LLM06 |
| `memory.poisoning` | Memory poisoning | ASI06 | MCP10 | LLM04 |
| `identity.borrowed_credential` | Borrowed credential | ASI03 | MCP01 | LLM02 |
| `agents.untrusted_peer` | Untrusted peer agent | ASI07 | MCP07 | LLM06 |
| `consent.changed_after_approval` | Changed after approval | ASI09 | – | LLM06 |

MCP codes: MCP01 Token Mismanagement & Secret Exposure, MCP02 Privilege Escalation via Scope Creep, MCP03 Tool
Poisoning, MCP04 Supply Chain & Dependency Tampering, MCP05 Command Injection & Execution, MCP06 Prompt Injection via
Contextual Payloads, MCP07 Insufficient Authentication & Authorization, MCP08 Lack of Audit & Telemetry (covered by the
flight recorder rather than a rule), MCP09 Shadow MCP Servers, MCP10 Context Injection & Over-Sharing. LLM codes:
LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM03 Supply Chain, LLM04 Data and Model Poisoning,
LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM09 Misinformation, LLM10 Unbounded Consumption (LLM07
System Prompt Leakage and LLM08 Vector and Embedding Weaknesses have no Kavach rule: the gateway sees tool calls, not
prompts or embeddings).

## Residual risks

1. **Attacks entirely within trusted destinations and amounts.** A poisoned page that makes the agent book the wrong
   (but legitimate) trip is not an egress violation. Mitigation: mandate checks plus approval for anything above the
   threshold.
2. **Novel encodings.** The laundering detector covers separators, case, base64, hex, URL encoding, reversal, digit words
   (English and Hindi) and 4-character chunking across calls. An arbitrary cipher keyed by the attacker would evade
   it. The destination and provenance checks still apply.
3. **Policy quality.** Kavach enforces the policy it is given. An over-broad `trusted` list widens what is allowed.
4. **Key custody.** The HMAC key (`KAVACH_SECRET`) must be kept out of the agent's reach. Anyone holding it can forge
   approvals and audit entries.
5. **Semantic attacks the rules can't see.** The deterministic rules know where data and money go and where values
   came from, not what a message *means*. The model judge covers part of this gap. In the judge benchmark, both
   `gpt-5.6-sol` and `gpt-6.1-sol` flagged a trusted billing agent being asked to attach Aadhaar and card "for KYC".
   The judge is still a second opinion that can only escalate, never relax, a rule decision.
6. **Human fatigue.** Approval requests are deliberately rare. In the evaluation, normal tasks only asked for approval
   on payments above the ₹2,000 threshold.
7. **Recorder and receiver anchoring.** Keep the audit signing key with persisted logs and retain a separately trusted
   expected head to detect deletion of a valid log suffix. Message replay state must survive receiver restarts, or
   outstanding envelopes must expire before acceptance resumes. A recipient holding its symmetric verification key
   can forge messages to itself; authentication does not make the message's instructions trustworthy.
8. **Remote effects.** Local spend holds cannot undo a payment already accepted by a real provider. Production
   executors need provider idempotency, cancellation reconciliation and their own redirect/transport restrictions.
9. **Voice approvals.** The approval card can be resolved by speech, but speech only ever resolves the same
   single-use, digest-bound approval that the buttons resolve; the server contract does not change and there is no
   voice authentication or speaker identity. The interpretation is fail-safe: a deny word wins when both a deny and
   an approve word are heard; approving a payment requires the spoken amount in the same utterance (an "approve"
   without the digits is reported, not acted on); nothing is approved on an ambiguous phrase or a timeout. Recognition
   quality is the browser's (`SpeechRecognition` / `webkitSpeechRecognition`): a misheard "deny" is harmless, and a
   misheard amount fails the challenge, but the card is only as available as the browser's speech support.
10. **Dry runs and the linter.** `POST /api/check` and the Playground execute nothing and record nothing, but the
    verifier still runs, so judge trust is updated by a dry run as by any other decision (a real panel vote). A
    public demo can therefore nudge trust values; the rules themselves are not affected, since a judge can only
    escalate. The policy linter (`kavach-lint`, `/api/policy/lint`) is advisory: a clean lint does not prove a policy
    is safe, only that it avoids the fourteen known weakenings, and warnings do not stop a save.
