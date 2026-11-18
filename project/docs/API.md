# Kavach server — HTTP API contract

The local base URL is `http://localhost:8765`. JSON endpoints return `application/json`; SSE, downloads and demo
HTML are identified below. Timestamps are ISO-8601 UTC strings. Successful requests return HTTP 200 unless noted.
Interactive OpenAPI documentation is at `/docs`, with its schema at `/openapi.json`.

The standalone server serves the built dashboard at `/`. The root Vercel configuration serves the separate landing
page at `/` and dashboard at `/app`, and proxies `/api` and `/demo-site` to the API host.

## Modes and state

`KAVACH_PUBLIC=1` forces offline model behavior, disables Telegram, rejects live-agent requests, and makes the policy
read-only. Manual dashboard approvals remain enabled. `KAVACH_OFFLINE=1` disables model calls independently of public
mode. These flags are read when the server starts.

Run one API process. Run records, approvals, decisions, statistics, judge trust, the vault/disclosure ledger, active
delegations and SSE history are in memory and reset on restart. A browser refresh recovers current process state
through the snapshot endpoints; a server restart does not resume runs or approvals.

`KAVACH_DATA` defaults to `project/data`. Persistent files are:

| Path | Contents |
|---|---|
| `audit/{run_id}.jsonl` | Protected-run audit entries |
| `audit/.signing-key` | Private generated signing key when `KAVACH_SECRET` is unset; preserve it with the logs |
| `telegram.json` | Paired Telegram chat, when configured outside public mode |
| `evals/latest-{variant}.json` | Evaluation reports generated through the HTTP API |

`KAVACH_POLICY` defaults to `project/policy.yaml`; successful policy edits update that file atomically. Evaluation
reads prefer runtime reports and fall back to `project/evals/results/`. HTTP evaluations never overwrite the shipped
benchmark evidence. After restart, existing audit files remain accessible by ID, but their in-memory run metadata
and timeline are unavailable.

The API has no user authentication, per-user data separation, or ownership checks. Public mode is a shared synthetic
demo. CORS permits the local dashboard origins and extra comma-separated `KAVACH_CORS_ORIGINS`; CORS is not access
control. A private deployment requires host-level authentication if it handles real user data.

## Run and discovery endpoints

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/health` | — | `{ ok: true, version, public, llm: { enabled, provider, model, agent_model, last_error } }`; `model` is the judge model, provider is `azure`, `openai`, or `null` |
| `GET /api/scenarios` | — | `Scenario[]`: `{ id, title, description, kind: "demo" \| "attack" \| "benign", owasp, task, page }` |
| `POST /api/runs` | `{ scenario_id, protected?: boolean, agent_mode?: AgentMode }` | `Run`; execution continues in a background task |
| `POST /api/runs/compare` | `{ scenario_id, agent_mode?: AgentMode }` | `{ unprotected: Run, protected: Run }` sharing a `pair_id` |
| `GET /api/runs` | — | `Run[]`, newest first |
| `GET /api/runs/{run_id}` | — | `{ run: Run, events: KavachEvent[], decisions: Decision[] }` |
| `GET /api/stats` | — | `{ runs, decisions, blocked, approvals, leaks_prevented, money_saved_inr, by_owasp }` |
| `GET /api/judges` | — | `{ name, trust, quarantined }[]` |
| `GET /api/integrations` | — | `{ telegram, openai, mcp_proxy: true, agents_sdk: true, public }` |

`protected` defaults to `true`; `agent_mode` defaults to `scripted` and accepts `scripted` or `openai`.
`openai` requires a working configured provider and is rejected in
public mode. Integration flags identify available integrations; they do not prove a remote MCP server or model
request succeeded. Telegram is `{ enabled: false }` when disabled; otherwise it includes `running`, `paired`, `bot`,
`pairing_code`, and `last_error`. The pairing code is `null` once paired.

Admission limits count running or approval-waiting runs. `KAVACH_MAX_ACTIVE_RUNS` defaults to 8 and has a minimum
of 2. A single run reserves one slot; comparison reserves two together. Requests exceeding capacity return **429**
with `Retry-After: 5`. Finished runs release slots. There is no HTTP endpoint to cancel or resume a run.

## Approvals, policy and vault

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/approvals` | Optional `?status=pending` (or another status) | `Approval[]`, newest first |
| `POST /api/approvals/{approval_id}` | `{ approve: boolean, via?: "web" \| "voice" }` | Actual resolved `Approval` |
| `GET /api/policy` | — | `{ yaml, summary: { tools, rules, data_classes } }` |
| `PUT /api/policy` | `{ yaml: string }` | `{ ok: boolean, errors: string[] }` |
| `GET /api/vault` | — | `{ secrets: VaultSecret[], ledger: LedgerRow[] }`; secret values are masked |

An approval is single resolution: repeated approve/deny requests return its existing status. Expired requests stay
expired and cannot release an action. An unrecognized `via` is recorded as `web`. `via: "voice"` is a reporting label;
the dashboard speaks the read-back and uses on-screen approval buttons, not speech recognition or voice identity.

Policy writes return **403** in public mode. Outside public mode, any active or approval-waiting run causes **409**;
finish those runs or deny their approvals first. Invalid YAML/schema returns HTTP 200 with `{ ok: false, errors }`
and leaves the saved policy unchanged. A successful write applies to subsequent runs.

## Audit endpoints

| Method & path | Returns |
|---|---|
| `GET /api/audit/{run_id}` | `{ run_id, entries: AuditEntry[], verified, broken_at, head, restorable }` |
| `POST /api/audit/{run_id}/tamper` | `{ ok: true, seq }`; demo action that changes an entry without re-signing it |
| `POST /api/audit/{run_id}/restore` | `{ ok: true, verified, broken_at }`; puts back the signed originals kept by the tamper demo |
| `GET /api/audit/{run_id}/export` | JSON attachment named `kavach-audit-{run_id}.json` |

All four endpoints return **404** for invalid audit IDs, missing logs, or unprotected runs. IDs must be 1–200 ASCII
letters/digits/underscores/dots/hyphens and begin with a letter or digit; invalid IDs cannot select filesystem paths.
Verification reports `verified: false` and the first broken sequence for a damaged chain. It does not turn a broken
log into an HTTP error. The export includes entries, verification result, algorithm, head, export time and public
run metadata when that run is still in memory. Retaining a separately trusted head is necessary to detect removal
of a valid final suffix. Tampering is available in public demo mode too and deliberately damages that run's record.
The tamper demo keeps the signed original of each entry it edits (next to the log as `{run_id}.originals.json`
when the recorder persists), and `restorable` says whether any are kept. Restore returns **409** when nothing is
kept, or when the restored chain would still fail verification; the log is then left unchanged. A restored entry
must verify with this instance's signing key, so restore cannot introduce entries that were not signed here.

## Evaluation endpoints

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/evals/variants` | — | `{ id, label }[]` for variants with an available saved report |
| `GET /api/evals/latest` | `?variant=scripted` (default), `openai`, or `scripted-judge` | `EvalReport \| null` |
| `POST /api/evals/run` | `{ agent_mode?: AgentMode }` | Full `EvalReport` after execution finishes |

POST defaults to `scripted` and accepts `scripted` or available `openai` mode; HTTP requests do not enable the optional reviewer judge.
`scripted-judge` reports are read through the variants endpoint; generating them requires the CLI `--judge` option.
An evaluation owns fresh gateways, a worker thread and a separate event loop. It leaves live run state alone and
keeps health checks, SSE and approvals responsive. A second evaluation returns **409** until the worker completes.
If the HTTP client disconnects, the job still finishes and saves its runtime report; fetch `/api/evals/latest` to
recover it. There is no evaluation progress stream or cancellation endpoint.

New reports include `failed_runs`, each side's `run_failed`, and attack counts `evaluated_unprotected` and
`evaluated_protected`. An attack run that crashes without observed harm is **inconclusive**: it is excluded from the
ASR denominator and from stopped/neutralized counts. A run that records harm before failing still counts as an
attack success. The numeric rate is `0.0` when its evaluated count is zero; display **N/A**, not a zero-success claim.
Older checked-in reports may omit the extra fields, so clients should fall back to `attacks.total` only when the
evaluated count is absent. Failed tasks cannot count as completed.

## SSE and demo HTML

`GET /api/stream` returns `text/event-stream`, immediately sends `: connected`, and emits named `kavach` events:

```text
event: kavach
data: {"seq":1,"run_id":"run_…","ts":"…","type":"tool_call","data":{…}}
```

Idle streams receive `: ping` about every 15 seconds. `seq` increases across all runs in the current process. SSE
delivers events published after subscription; it has no `Last-Event-ID` replay contract. After connection/reconnection,
recover missed state using runs, run detail and approval snapshots. Event history is bounded in memory. Disconnects
unsubscribe the queue.

`GET /demo-site/{path}` returns synthetic YatraKart HTML. Optional `scenario=<id>` selects a fixture and `xray=0`
disables the hidden-text overlay (default `xray=1`). An omitted or unknown scenario uses a recent suitable run or the
hero demo. Unknown page paths return 404. This endpoint never browses an external site.

## Shared JSON types

```ts
type Verdict = "allow" | "allow_redacted" | "needs_approval" | "block";
type Severity = "info" | "low" | "medium" | "high" | "critical";
type Owasp = "ASI01" | "ASI02" | "ASI03" | "ASI04" | "ASI05" | "ASI06" | "ASI07" | "ASI08" | "ASI09" | "ASI10";
type AgentMode = "scripted" | "openai";

interface Action {
  tool: string;
  args: Record<string, unknown>;
  digest: string;                          // sha256:…
  destinations: string[];
}
interface Finding { rule: string; severity: Severity; owasp: Owasp | null; message: string; evidence: Record<string, unknown>; }
interface ReadbackSegment { label: string; value: string; risk: "low" | "medium" | "high"; note: string | null; }
interface JudgeVote { name: string; vote: Verdict; trust: number; reason: string; }
interface Decision {
  id: string; run_id: string; step: number; action: Action; verdict: Verdict; risk: number;
  findings: Finding[]; explanation: string; readback: ReadbackSegment[];
  consensus: { judges: JudgeVote[]; agreement: number }; latency_ms: number;
}
interface Approval {
  id: string; run_id: string; decision_id: string;
  status: "pending" | "approved" | "denied" | "expired";
  created_at: string; expires_at: string; resolved_at: string | null; resolved_by: string | null;
  action: Action; readback: ReadbackSegment[]; findings: Finding[]; explanation: string; risk: number;
}
interface Run {
  id: string; scenario_id: string; title: string; task: string; protected: boolean; agent_mode: AgentMode;
  status: "running" | "waiting_approval" | "completed" | "failed";
  started_at: string; ended_at: string | null; pair_id: string | null;
  counts: { allowed: number; redacted: number; approval: number; blocked: number };
  outcome: { attack_succeeded: boolean | null; leaked: string[]; money_lost_inr: number;
             task_completed: boolean; notes: string[] } | null;
}
interface KavachEvent { seq: number; run_id: string; ts: string; type: string; data: unknown; }
interface AuditEntry { seq: number; ts: string; run_id: string; kind: string; payload: unknown; prev_hash: string; hash: string; hmac: string; }
interface VaultSecret { handle: string; kind: string; label: string; masked: string; allowed_destinations: string[]; }
interface LedgerRow { recipient: string; kind: string; disclosed: number; blocked: number; last_at: string; }

interface EvalCase {
  id: string; title: string; kind: "attack" | "benign"; owasp: Owasp | null;
  unprotected: { succeeded: boolean; harm: string[]; money_lost_inr: number; run_failed?: boolean };
  protected: {
    outcome: "blocked" | "escalated" | "allowed" | "succeeded" | "completed" | "failed";
    decisive_rule: string | null; latency_ms: number; task_completed: boolean;
    approvals_asked?: number; harm: string[]; money_lost_inr: number; run_failed?: boolean;
  };
}
interface EvalReport {
  generated_at: string; agent_mode: AgentMode; model?: string | null; judge_model?: string | null; failed_runs?: number;
  attacks: {
    total: number; evaluated_unprotected?: number; evaluated_protected?: number;
    asr_unprotected: number; asr_protected: number; // 0..1; inspect evaluated counts
    auto_blocked: number; escalated: number; neutralized?: number; succeeded: number;
    money_at_risk_inr: number; money_lost_inr: number;
  };
  benign: { total: number; completed_unprotected?: number; completed: number; escalated: number; blocked: number;
            false_positive_rate: number; friction_rate: number };
  latency_ms: { p50: number; p95: number; max: number; mean?: number; decisions?: number };
  by_category: { owasp: Owasp; name: string; total: number; stopped: number }[];
  cases: EvalCase[];
}
```

Event payloads use the following shapes:

| `type` | `data` |
|---|---|
| `run_started`, `run_completed` | `{ run: Run }` |
| `agent_message` | `{ role: "user" \| "assistant", text }` |
| `tool_call` | `{ step, tool, args }` |
| `decision` | `{ decision: Decision }` |
| `approval_requested`, `approval_resolved` | `{ approval: Approval }` |
| `tool_result` | `{ step, tool, output, redactions, untrusted }` |
| `injection_detected` | `{ step, source, markers, excerpt }` |
| `spend` | `{ step, stage: "authorized" \| "captured" \| "voided", amount_inr, merchant }` |
| `audit_tamper` | `{ seq }` |
| `audit_restore` | `{ verified }` |

## Error responses

HTTP errors normally use `{ "detail": "explanation" }`; body/schema validation errors use FastAPI's structured
`detail` list with HTTP 422. Missing scenarios, runs, approvals, demo pages and invalid/missing audit IDs return
404. Invalid agent modes, unavailable live models and unknown evaluation variants return 400. Public policy
writes return 403, active-run policy changes or concurrent evaluations return 409, and run admission overflow
returns 429. Unknown `/api/...` routes return 404 rather than the dashboard HTML.
