# Core security QA — 4 November 2026

Scope: `kavach/*.py` and the deterministic gateway. No paid model requests, Telegram sends, deployment, commits or pushes.

## Reproduced and fixed

| Boundary | Reproduction and correction |
|---|---|
| URL trust | `https://yatrakart.in:443@evil.example/` passed the domain allowlist. Destination matching now parses the real authority, rejects ambiguous backslashes/control characters, preserves URL path case, and checks independent domain routes alongside URLs/emails. |
| Hostname extraction | `host=yatrakart.in.attacker` was extracted as trusted `yatrakart.in`; uncommon suffixes were ignored. The complete DNS hostname is now extracted. |
| Data egress | No destination granted blanket secret rehydration. Raw sensitive data sent to a trusted site bypassed data-class restrictions; JSON keys and three-digit CVVs escaped fingerprints. These paths now enforce the same explicit data grants, and unknown forbidden PII blocks execution. |
| PII ingress | Indian passports were matched as one letter plus eight digits. Valid one-letter/seven-digit passports now receive vault handles. |
| Disclosure history | Changing the URL path/query reset low-and-slow tracking. URL variants now share host-level history. |
| Canonical consent | Nested action arguments remained mutable and executors received the original, unnormalized values. Actions now own canonical snapshots, and those canonical values are the executed values. Non-finite/non-JSON actions fail closed. |
| Read-back | Payment cards rounded away paise; CC and BCC were absent. Exact paise and secondary recipients are now visible. |
| Payment amount/budget | `1e6` and `100 then 9000` were read as tiny numeric prefixes; negative amounts lost their sign. Parsing now requires a complete supported amount. Invalid/zero payments block. Decimal and zero user budgets are preserved. |
| Spend reservation | `authorize()` trusted an earlier check, permitting concurrent approval overspend, in-flight duplicates and transaction-count bypass. It now atomically rechecks the delegation, remaining budget, merchant/category, duplicates and count. Changed unapproved actions reserve their final amount. Cancellation, tool errors and release failures void outstanding holds. |
| Concurrent calls | Identical asynchronous nonpayment actions could both execute. A live action digest now prevents that duplicate. Per-call context preserves audit/event step IDs while other calls run. |
| Approvals | A request could be approved after its creation deadline, a resolved future could lose a timeout race, and cancellation left pending requests. Resolve/wait enforce the stored deadline and settle cancellation as `expired` with `resolved_by=cancelled`. |
| Provenance | `owner@safe.in` in the task incorrectly authorized the suffix `ner@safe.in`. Identifier matching now checks boundaries. The duplicate registration of poisoned descriptions was removed. |
| Policy | NaN/infinite/negative budgets, invalid limits and broken regexes passed validation and failed or weakened runtime checks. Security numeric constraints and regex compilation now run during policy validation. |
| Optional reviewer | Raw task text, action arguments and injection excerpts could reveal identifiers to the reviewer model. Its complete prompt now passes through the vault. Malformed reviewer JSON abstains instead of crashing the gateway. |
| Audit | Run IDs allowed path traversal; restarting reset chain sequence; malformed records raised exceptions; a valid file from another run verified; returned nested records could mutate memory. IDs/paths are constrained, disk chains resume, malformed records report a broken sequence, run IDs are bound during verification, and views are copied. |
| Key custody | Every unconfigured instance used a public development key. Instances now get random keys; persistent audit directories atomically create/reuse a 32-byte `.signing-key` with mode `0600`. Explicit `secret`/`KAVACH_SECRET` still take precedence. |
| Event history | Published run/approval objects changed historical events after mutation. History, return values and subscribers now receive independent snapshots. |

Regression evidence is in `tests/test_core_security.py` and `tests/test_gateway_security.py`. Every corrected failure class was observed failing before its production fix.

## Verification

- `.venv/bin/python -m pytest tests/test_core.py tests/test_core_security.py tests/test_gateway.py tests/test_gateway_security.py -q`: **121 passed**.
- Full shared `.venv/bin/python -m pytest -q`: **192 passed** at the final core audit gate.
- In-memory offline `run_eval('scripted', write=False, concurrency=6)`: **31/31 attacks stopped** (28 blocked, 3 escalated/denied), protected ASR **0%**, **20/20 benign tasks completed**, false positives **0%**, **0 failed runs**, four expected payment approvals. All ten OWASP categories stopped every included case.
- `git diff --check` and `.venv/bin/python -m compileall -q kavach`: passed.

## Operational limits

- Existing audit files signed with the former default key are not silently re-signed. Use their original explicit key to verify/archive them; retain `.signing-key` with the audit directory thereafter.
- The audit chain detects edits, reordering and internal deletion. Removing a valid suffix cannot be detected without a separately retained expected head; multiple OS processes writing the same run are not coordinated by this in-process lock.
- Payment holds are local accounting. A remote payment that succeeds just before cancellation/error needs provider idempotency and reconciliation; this gateway cannot roll back that remote side effect.
- `requires_signature` gates configured peer identities. The host-authenticated envelope adapter in `kavach/integrations/agent_messages.py` supplies receiver authentication in the protected demos; arbitrary integrations must install that adapter and provision receiver keys. Its replay cache is in memory and HMAC is symmetric authentication; see `QA_INTEGRATIONS.md`.
- Intent/provenance/injection detection and encoded-data reconstruction remain deterministic heuristics. Four-character chunk coverage, arbitrary encodings, alternate recipient infrastructure, redirects/DNS rebinding, and semantic misuse within permitted destinations remain outside a universal prevention guarantee. Tool executors must enforce their own transport/redirect behavior and truthful category metadata.
