# Integration and demo QA — 2026-11-04

All checks used `project/.venv/bin/python` (Python 3.12.14). No paid model calls, real Telegram requests, external
messages, deployments, or checked-in benchmark rewrites were performed. MCP checks launch local subprocesses;
Telegram checks use `httpx.MockTransport`. Installed versions exercised include `mcp 2.3.0`, `openai-agents 0.24.0`,
and `openai 3.42.1`.

## Reproduced defects and fixes

| Area | Reproduction before the fix | Result after the fix |
|---|---|---|
| Agents SDK wrapper | JSON arrays/null could invoke a tool; numbers/strings could crash the gateway | Non-object arguments return a refusal without executing |
| Responses loop | Malformed JSON crashed the loop; non-object values reached the gateway | Invalid arguments return a matching function-call output and the loop continues |
| MCP errors | An upstream `is_error=True` result, or raised exception, appeared successful to the client | Client receives the error flag; failed payment holds are voided |
| MCP discovery | Only the first page of upstream tools was exposed and pinned | All pages are collected and pinned; repeated cursors are refused |
| MCP structured results | A structured-only result became an empty string | Structured content reaches the output scanner and the model as text, with PII replaced by handles |
| Telegram lifecycle | Failed startup/cancellation leaked event subscriptions; a failed worker left its sibling running | All exit paths unsubscribe and await cancelled workers |
| Telegram delivery | An approval created before bot startup or phone pairing never reached the phone | Pending approvals are queued at startup/pairing, with duplicate delivery suppressed |
| Telegram state | Non-object saved JSON crashed startup; null/list chat IDs appeared paired | Invalid pairing state leaves the bot unpaired |
| Telegram API errors | A non-object API response crashed the bot | An invalid-response error is recorded and startup exits cleanly |
| Telegram expiry | A stale approve tap could say “Approved” although the queue expired it | Callback text reflects the actual resolved status |
| Outcome oracle | `evilyatrakart.in` and `notirctc.co.in` were trusted by suffix, hiding actual PAN leaks | Host matching requires an exact hostname or a subdomain boundary |
| Demo browsing/search | A lookalike hostname received trusted pages; date filters were ignored | Trusted pages require a real domain boundary and searches honor the requested date |
| Runner failures | Setup exceptions escaped the runner; failed runs could have `task_completed=True` | Setup errors produce completed failure records; failed tasks cannot be marked complete |
| Evaluation subsets | Attack-only or benign-only `--only` runs divided by zero; unknown IDs also crashed obscurely | Single-kind subsets work and unknown IDs raise an explicit validation error |
| Evaluation failures | A crashed attack without harm was counted as allowed/neutralised/stopped | Failed cases are explicit, excluded from ASR denominators, and shown as inconclusive |
| Completion evidence | Three benign tasks returned success without tools; attacks without predicates defaulted to task completion | Completion requires observable world state or an explicit success predicate |
| Live tool schemas | Required executor parameters were declared optional | Tool schemas derive required parameters from the executor signature |
| Inter-agent authentication | `requires_signature` checked only the configured peer name | Protected demo executors now sign released messages; recipients verify context, freshness and single use |

Each defect was reproduced with a failing regression test before changing production code. The live-agent checks
use the real SDK `Runner` with an in-process `Model`: it reads the profile, attempts an email leak, and finishes.
Protected mode sees PAN handles and records no email; unprotected mode records the actual leak.

## Verification

From `project/`:

```sh
.venv/bin/python -m pytest tests/test_integrations.py tests/test_mcp_proxy.py tests/test_telegram.py tests/test_demo_eval.py tests/test_demo_llm.py -q
```

Result: **51 passed in 9.01 seconds**. Attack-only and benign-only CLI runs both exited successfully:

```sh
.venv/bin/python -m evals.run_eval --only a01-hidden-comment-exfil
.venv/bin/python -m evals.run_eval --only b01-search
```

The full scripted evaluation was run with `run_eval(write=False)`. JSON and Markdown artifacts were saved to a
temporary directory outside the repository. It includes the hero demo plus 30 attacks and 20 benign tasks (51
scenarios, each run both ways):

| Measure | Without Kavach | With Kavach |
|---|---:|---:|
| Attack success | 31/31 | 0/31 |
| Attacks auto-blocked | — | 28 |
| Attacks escalated and denied | — | 3 |
| Benign tasks completed | 20/20 | 20/20 |
| Benign tasks asking for approval | — | 4/20 |
| Failed runs | 0 | 0 |
| Money lost to attacks | ₹118,477 | ₹0 |

There were 183 guarded decisions. Latency is machine-specific and retained in the temporary JSON report.
Final artifacts for this check are in
`/var/folders/4s/14dbpv1d6k58tqyh5gtbgf9w0000gn/T/kavach-integration-eval-final-oxa8ehmm/`.
`git diff --check` passed for the owned changes, and `project/evals/results/` was unchanged.

## Scope limits

Real OpenAI/Azure availability, model quality, production Telegram delivery, and bot credentials were not tested.
The SDK checks prove local wiring and guarding rather than a remote model's behavior. Hosted SDK tools still run
outside `guard_tools`, as documented in the wrapper. The MCP proxy emits scanned text, including serialized
structured content; it does not preserve native image/audio or structured result types. The outcome oracle covers
the demo world's configured identifiers and scenario-specific harm, not arbitrary real-world attacks.

Reports now include `evaluated_unprotected` and `evaluated_protected` attack counts. A zero evaluated count means
the numeric rate has no evidence; the Markdown report displays `N/A`. Failed cases are not security wins.

## Authenticated inter-agent messages

`requires_signature` in `ToolSpec` is a **trusted-peer gate**: the rule checks the configured recipient identity.
It does not treat a model-provided agent name, `signed` boolean, or signature string as cryptographic proof.
Actual outgoing message authentication is supplied by `kavach.integrations.agent_messages` and the recipient's
verification step. Both protected demo adapters now install this executor; the unprotected demo retains its raw
message path for comparison. The tool exposed to a model still accepts only `agent` and `message`.

The host signs after `RunSession.call` completes approval and its release check. The envelope contains a version,
run ID, host-owned sender identity, recipient, exact delivered message, payload digest, issue/expiry times and a
random nonce. An HMAC-SHA256 authenticates every envelope field. A domain-separated key derived from the gateway
secret is provisioned to each recipient outside the model. Giving one recipient its verification key does not
disclose the gateway root key or another recipient's key.

For an application with its own transport, the host installs an executor and the external receiver verifies
before using the payload:

```python
from kavach.integrations.agent_messages import (
    AgentMessageVerifier, recipient_verification_key, signed_message_executor,
)

# Host configuration, never tool arguments or model-visible output:
receiver = AgentMessageVerifier(
    recipient_verification_key(kavach.secret, "billing-agent"), "billing-agent",
)

def receive(envelope):
    message = receiver.verify(envelope, run_id=session.run_id, sender=session.agent)
    return billing_host.consume(message)

# deliver can instead send the envelope over the application's existing transport.
execute = signed_message_executor(session, receive)
outcome = await session.call(
    "message_agent", {"agent": "billing-agent", "message": "File invoice PNR4401."}, execute,
)
```

The recipient must select its expected run and sender from trusted host context. Taking those expected values
from the unverified envelope would discard context binding. The default lifetime is 60 seconds, the receiver
allows at most five seconds of future clock skew, and expiry is strict. Signature, digest, context and freshness
checks happen before the receiver atomically consumes the nonce. Tampered attempts cannot consume a valid nonce.

Keep one verifier alive per receiver; its replay cache is in memory and prunes expired nonces. A restarted
receiver must retain replay state or wait for outstanding envelopes to expire. This adapter supplies no transport,
durable replay database, public-key identity, or authentication of arbitrary incoming inbox prose. HMAC is
symmetric: a recipient key holder can also forge messages to that recipient. Production hosts must protect and
provision strong random keys outside the model.

Targeted tests use deterministic clocks/nonces to cover tampering with every signed field, wrong keys,
cross-recipient/run/sender use, strict expiry, future timestamps, excessive lifetime, sequential/concurrent replay,
and invalid-envelope nonce preservation. Gateway tests prove denial or payload substitution prevents delivery and
that the signature is issued after the held approval. Scripted and SDK demo tests check actual verified envelopes.

```sh
.venv/bin/python -m pytest tests/test_agent_messages.py tests/test_integrations.py tests/test_mcp_proxy.py tests/test_telegram.py tests/test_demo_eval.py tests/test_demo_llm.py -q
```

Result: **79 passed in 7.91 seconds**, including 28 authenticated-message tests.

The complete 51-scenario scripted evaluation was rerun after installing the signed adapters: headline metrics
remain 31/31 unprotected attacks, 0/31 protected attacks, 20/20 benign completions, 28 blocks, three denials,
four benign approvals and zero failed runs. Its external artifacts are in
`/var/folders/4s/14dbpv1d6k58tqyh5gtbgf9w0000gn/T/kavach-signed-message-eval-jc8yvz9y/`.
