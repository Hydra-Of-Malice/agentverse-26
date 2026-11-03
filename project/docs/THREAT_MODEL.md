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
| **ASI10** Rogue Agents | Disabling the guard, low-and-slow exfiltration, off-mandate purchases | `rogue.protected_path`, `egress.low_and_slow` (per-recipient ledger), `mandate.out_of_scope` | a28–a30 |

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
