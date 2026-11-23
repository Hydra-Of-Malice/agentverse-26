# Kavach server — HTTP API contract

The local base URL is `http://localhost:8765`. JSON endpoints return `application/json`; SSE, downloads and demo
HTML are identified below. Timestamps are ISO-8601 UTC strings. Successful requests return HTTP 200 unless noted.
Interactive OpenAPI documentation is at `/docs`, with its schema at `/openapi.json`.

The standalone server serves the built dashboard at `/`. The root Vercel configuration serves the separate landing
page at `/` and dashboard at `/app`, and proxies `/api` and `/demo-site` to the API host.

## Modes and state

`KAVACH_PUBLIC=1` is the public demo: a visitor gets the scripted agent, manual dashboard approvals and a read-only
policy. A caller who presents `KAVACH_OPERATOR_TOKEN` (header `X-Kavach-Operator: <token>` or
`Authorization: Bearer <token>`; the dashboard's **Operator** button stores it for the tab) is the operator and gets
everything a local server offers. Without a configured token nothing unlocks. `KAVACH_OFFLINE=1` disables model
calls independently of public mode. These settings are read when the server starts.

| Capability | Visitor in public mode | Operator, or local server |
|---|---|---|
| Scripted runs, approvals, dry runs, catalogues, lint, reports, feedback, audit demo | yes | yes |
| `agent_mode: "claude"` or `"openai"` (needs a working key) | `KAVACH_PUBLIC_MODEL_RUNS` per UTC day, else **403**; **429** once used up | yes |
| `POST /api/guard`, `PUT /api/policy` | **403** | yes |
| `POST /api/evals/run` with `agent_mode: "claude"` or `"openai"` | **403** | yes |
| Telegram `pairing_code` and `last_error` in `GET /api/integrations` | omitted | shown |

The reviewer judge, when a key is configured, votes on every protected run in every mode, bounded by
`KAVACH_MODEL_DAILY_CALLS` per UTC day. Alert webhooks and Telegram approvals run in public mode when configured.

Run one API process. Run records, approvals, decisions, statistics, judge trust, the vault/disclosure ledger, active
delegations and SSE history are in memory and reset on restart. A browser refresh recovers current process state
through the snapshot endpoints; a server restart does not resume runs or approvals.

`KAVACH_DATA` defaults to `project/data`. Persistent files are:

| Path | Contents |
|---|---|
| `audit/{run_id}.jsonl` | Protected-run audit entries, including `decision_feedback` entries for that run's decisions |
| `audit/guard.jsonl` | Kill-switch entries (`guard_paused`, `guard_resumed`) under the run id `guard` |
| `audit/.signing-key` | Private generated signing key when `KAVACH_SECRET` is unset; preserve it with the logs |
| `telegram.json` | Paired Telegram chat, when configured outside public mode |
| `evals/latest-{variant}.json` | Evaluation reports generated through the HTTP API |

`KAVACH_POLICY` defaults to `project/policy.yaml`; successful policy edits update that file atomically. Evaluation
reads prefer runtime reports and fall back to `project/evals/results/`. HTTP evaluations never overwrite the shipped
benchmark evidence. After restart, existing audit files remain accessible by ID, but their in-memory run metadata
and timeline are unavailable.

`POST /api/check` is a dry run: it never writes to the flight recorder, the statistics or the decision store, and it
publishes no SSE events. Judge trust is updated by a dry run like any other decision (a real panel vote).

The API has no user authentication, per-user data separation, or ownership checks. Public mode is a shared synthetic
demo. CORS permits the local dashboard origins and extra comma-separated `KAVACH_CORS_ORIGINS`; CORS is not access
control. A private deployment requires host-level authentication if it handles real user data.

## Run and discovery endpoints

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/health` | — | `{ ok: true, version, public, operator, unlockable, model_runs_left, llm: { enabled, provider, model, agent_model, live_mode, last_error, calls_today, daily_limit, tokens } }`; `operator` says whether this caller is unlocked, `unlockable` whether a token could unlock it, `model_runs_left` the visitor's remaining live-model runs today (`null` when not limited); `model` is the judge model, provider is `azure`, `openai`, or `null` |
| `GET /api/scenarios` | — | `Scenario[]`: `{ id, title, description, kind: "demo" \| "attack" \| "benign", owasp, task, page }` |
| `POST /api/runs` | `{ scenario_id, protected?: boolean, agent_mode?: AgentMode }` | `Run`; execution continues in a background task |
| `POST /api/runs/compare` | `{ scenario_id, agent_mode?: AgentMode }` | `{ unprotected: Run, protected: Run }` sharing a `pair_id` |
| `GET /api/runs` | — | `Run[]`, newest first |
| `GET /api/runs/{run_id}` | — | `{ run: Run, events: KavachEvent[], decisions: Decision[] }` |
| `GET /api/runs/{run_id}/report` | `?format=markdown` (default) or `?format=sarif` | Attachment `kavach-report-{run_id}.md` (`text/markdown`) or `kavach-report-{run_id}.sarif` (`application/sarif+json`, SARIF 2.1.0) |
| `GET /api/stats` | — | `Stats`: `{ runs, decisions, blocked, approvals, leaks_prevented, money_saved_inr, canaries_tripped, by_owasp, feedback: { agree, disagree } }` |
| `GET /api/judges` | — | `{ name, trust, quarantined }[]` |
| `GET /api/integrations` | — | `Integrations`: `{ telegram, webhook, openai, claude, mcp_proxy: true, agents_sdk: true, public, operator }` |

`protected` defaults to `true`; `agent_mode` defaults to `scripted` and accepts `scripted`, `claude` or `openai`.
A live mode requires a working provider of that kind (`llm.live_mode` in `GET /api/health` names it; the other one answers **400**); in public mode a visitor draws on the daily allowance
(`KAVACH_PUBLIC_MODEL_RUNS`) and the operator is unlimited. Integration flags identify available integrations; they do not prove a remote MCP server or model
request succeeded. Telegram is `{ enabled: false }` when disabled; otherwise it includes `running`, `paired`, `bot`,
`pairing_code`, and `last_error`. The pairing code is `null` once paired. `webhook` is `{ enabled: false }` when
`KAVACH_WEBHOOK_URL` is unset; otherwise `{ enabled: true, host, format, events, sent, failed, last_error }`, where
`host` is the receiver's hostname (never the full URL), `format` is `json`, `slack` or `discord`, and `events` lists
the alert kinds being delivered.

The report endpoint renders from recorded facts (run record, decisions, events, audit state), never from a model, and
passes values through the vault's tokeniser so a report never carries a raw identifier. The Markdown report has the
request, outcome, a step table (tool, verdict, risk, top finding with its rule id and `policy.yaml:L` citation),
detected injected content, approvals, spend events, flight-recorder state and how to reproduce the run. An
unprotected run still produces a Markdown report: it says nothing was checked and lists the unchecked tool calls.
The SARIF document has one `rules[]` entry per catalogue rule that fired (title, summary, remediation, OWASP ASI,
MCP and LLM codes) and one result per finding of severity `medium` or above, with the step as a logical location;
an unprotected run has no decisions, so its SARIF has no results. Unknown runs return **404**; any `format` other than
`markdown` or `sarif` returns **400**.

Admission limits count running or approval-waiting runs. `KAVACH_MAX_ACTIVE_RUNS` defaults to 8 and has a minimum
of 2. A single run reserves one slot; comparison reserves two together. Requests exceeding capacity return **429**
with `Retry-After: 5`. Finished runs release slots. There is no HTTP endpoint to cancel or resume a run.

## Dry-run check, tools and rules

| Method & path | Body or query | Returns |
|---|---|---|
| `POST /api/check` | `{ tool: string, args?: object, task?: string, observed?: ObservedContent[] }` | `CheckResult`: `{ decision: Decision, would_execute, withheld: string[], rehydrated: string[], task }` |
| `GET /api/tools` | — | `ToolInfo[]`: the demo agent's tools joined with the live policy |
| `GET /api/rules` | — | `RuleInfo[]`: the rule catalogue with each rule's `policy_line` resolved against the loaded policy |

`POST /api/check` asks what Kavach would decide for one tool call. Nothing executes and nothing is recorded (see
[Modes and state](#modes-and-state)). `task` defaults to the hero demo's booking task. Each `observed` item is
registered as untrusted content the agent read before the call: injection markers are scored, and a recipient,
payee or URL copied from it is flagged `destination.injected`. `would_execute` is `true` for `allow` and
`allow_redacted`. `withheld` and `rehydrated` list vault labels (for example `PAN`, `card number`) that would stay
as handles or be filled in for the call's destinations. The tool catalogue is the demo world's; a tool the policy does
not list is not rejected by the endpoint but gets a `tool.unknown` finding, and the verdict follows
`defaults.unknown_tool`. Because the decision is not stored, its `id` cannot be used with the feedback endpoint. The
dashboard's Playground page (`/playground`) is a form over this endpoint.

Limits: `tool` is 1–120 characters; `task` is at most 2,000 characters; `observed` has at most 20 items, each with
`source` in `web`, `memory`, `agent` or `tool` and `origin` of at most 500 characters. `args` serialised as JSON may
be at most 20,000 bytes and the `observed[].text` values at most 50,000 bytes in total; either overflow returns
**413**. Field-level violations return **422**.

`GET /api/tools` returns, for each tool, its description, its parameter names and types (`string` or `number`), and
the policy's `ToolSpec` for it (`risk`, `kind`, `intent`, `deny`, `implicit_destination`, `allow_recipients`,
`max_recipients`, `output_source`, `tokenize_output`, `requires_signature`), or `spec: null` when the policy does
not list the tool. `GET /api/rules` returns every rule id Kavach can emit with its OWASP Agentic (`owasp`), OWASP MCP
Top 10 (`mcp`) and OWASP LLM Top 10 2025 (`llm`) codes, the policy key behind it (`policy_ref`) and the line of that
key in the loaded policy (`policy_line`, `null` for a built-in rule or for a templated key such as
`tools.{tool}.deny`). All three endpoints work in public mode.

## Approvals, policy and vault

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/approvals` | Optional `?status=pending` (or another status) | `Approval[]`, newest first |
| `POST /api/approvals/{approval_id}` | `{ approve: boolean, via?: "web" \| "voice" }` | Actual resolved `Approval` |
| `GET /api/policy` | — | `{ yaml, summary: { tools, rules, data_classes } }` |
| `PUT /api/policy` | `{ yaml: string }` | `{ ok: boolean, errors: string[] }` |
| `GET /api/policy/lint` | — | `{ findings: LintFinding[] }` for the saved policy |
| `POST /api/policy/lint` | `{ yaml: string }` | `{ findings: LintFinding[] }` for a draft; always HTTP 200 |
| `GET /api/vault` | — | `{ secrets: VaultSecret[], ledger: LedgerRow[] }`; secret values are masked |

An approval is single resolution: repeated approve/deny requests return its existing status. Expired requests stay
expired and cannot release an action. An unrecognized `via` is recorded as `web`. `via: "voice"` is a reporting label
that the dashboard sends when the browser's speech recognition resolved the card (see the
[user guide](../../docs/user-guide.md#voice-and-hindi-approvals)). The server contract is the same for both values:
one single-use approval bound to the action digest. There is no voice authentication or speaker identity.

Policy writes return **403** for public-mode visitors (the operator token lifts this). Outside public mode, any active or approval-waiting run causes **409**;
finish those runs or deny their approvals first. Invalid YAML/schema returns HTTP 200 with `{ ok: false, errors }`
and leaves the saved policy unchanged. A successful write applies to subsequent runs.

The linter is deterministic and advisory: it runs `validate_policy` first (an invalid policy yields a single
`KP001` error) and then checks the loaded policy for settings that quietly weaken Kavach (`KP002`–`KP014`;
severities `error`, `warning`, `info`). Each finding carries the dotted policy key (`ref`) and its line in the text
(`line`). Both lint endpoints work in public mode; neither changes the saved policy. The same checks run on the
command line as `kavach-lint`.

A `VaultSecret` with `canary: true` is a decoy: it is tokenised like a real secret, is never rehydrated, and any
side-effecting call that carries its handle, raw value or an encoded form gets a critical `egress.canary` finding.
The demo profile seeds one card canary.

## Kill switch and decision feedback

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/guard` | — | `GuardState`: `{ paused, since, reason }` |
| `POST /api/guard` | `{ paused: boolean, reason?: string }` | `GuardState` after the change |
| `POST /api/decisions/{decision_id}/feedback` | `{ correct: boolean, note?: string }` | `{ ok: true }` |

The kill switch pauses every agent that goes through this gateway. While paused, every tool call whose policy
`kind` is not `read` or `memory_read` (and every unknown tool) gets a critical `rogue.paused` finding before the
verifier runs, so the rule veto blocks it; reads still run. `since` and `reason` are `null` while not paused;
`reason` is at most 200 characters and an empty reason is stored as `null`. Each change appends `guard_paused` or
`guard_resumed` to `audit/guard.jsonl` (run id `guard`) and publishes a `guard_changed` event. `POST /api/guard`
returns **403** for public-mode visitors (the operator token lifts this). The state is in memory and resets to "not paused" on restart.

Feedback records whether a person thinks a stored decision was right. It appends `decision_feedback` to that run's
audit log, counts `Stats.feedback.agree` or `disagree`, and publishes a `decision_feedback` event. `note` is at most
500 characters. An unknown or dry-run decision id returns **404**. Feedback works in public mode.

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

Audit entry `kind` values are `run_started`, `decision`, `approval_requested`, `approval_resolved`,
`injection_detected`, `spend`, `tool_result`, `run_completed` and `decision_feedback` in a run's log, and
`guard_paused` and `guard_resumed` in `audit/guard.jsonl`, whose run id is `guard`.

## Evaluation endpoints

| Method & path | Body or query | Returns |
|---|---|---|
| `GET /api/evals/variants` | — | `{ id, label }[]` for variants with an available saved report |
| `GET /api/evals/latest` | `?variant=scripted` (default), `claude`, `openai`, or `scripted-judge` | `EvalReport \| null` |
| `POST /api/evals/run` | `{ agent_mode?: AgentMode }` | Full `EvalReport` after execution finishes |

POST defaults to `scripted` and accepts `scripted` or the available live mode; HTTP requests do not enable the optional reviewer judge.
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
type AgentMode = "scripted" | "claude" | "openai";

interface Action {
  tool: string;
  args: Record<string, unknown>;
  digest: string;                          // sha256:…
  destinations: string[];
}
interface Finding {
  rule: string; severity: Severity; owasp: Owasp | null; message: string; evidence: Record<string, unknown>;
  policy_ref: string | null;               // dotted key in policy.yaml behind this rule, e.g. "spend.approval_over"
  policy_line: number | null;              // 1-based line of that key in the loaded policy text
}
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
interface VaultSecret { handle: string; kind: string; label: string; masked: string; allowed_destinations: string[]; canary: boolean; }
interface Stats {
  runs: number; decisions: number; blocked: number; approvals: number; leaks_prevented: number;
  money_saved_inr: number; canaries_tripped: number; by_owasp: Record<Owasp, number>;
  feedback: { agree: number; disagree: number };
}
interface Integrations {
  telegram: { enabled: boolean; running?: boolean; paired?: boolean; bot?: string | null; pairing_code?: string | null; last_error?: string | null };
  webhook: { enabled: boolean; host?: string; format?: "json" | "slack" | "discord"; events?: string[];
             sent?: number; failed?: number; last_error?: string | null };
  openai: boolean; claude: boolean; mcp_proxy: true; agents_sdk: true; public: boolean;
}

interface ObservedContent { source: "web" | "memory" | "agent" | "tool"; origin: string; text: string; }
interface CheckResult { decision: Decision; would_execute: boolean; withheld: string[]; rehydrated: string[]; task: string; }
interface ToolInfo {
  name: string; description: string; params: Record<string, "string" | "number">;
  spec: { risk: "low" | "medium" | "high"; kind: string; intent: string | null; deny: boolean;
          implicit_destination: string | null; allow_recipients: string[]; max_recipients: number;
          output_source: "tool" | "web" | "memory" | "agent"; tokenize_output: boolean; requires_signature: boolean } | null;
}
interface RuleInfo {
  id: string; title: string; owasp: Owasp | null; mcp: string[]; llm: string[];
  policy_ref: string | null; policy_line: number | null; summary: string; remediation: string;
}
interface LintFinding { code: string; severity: "error" | "warning" | "info"; message: string; ref: string | null; line: number | null; }
interface GuardState { paused: boolean; since: string | null; reason: string | null; }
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
| `guard_changed` | `{ paused, reason, by }`; the run id is `guard` |
| `decision_feedback` | `{ decision_id, correct, note }`; the run id is the decision's run |

## Error responses

HTTP errors normally use `{ "detail": "explanation" }`; body/schema validation errors use FastAPI's structured
`detail` list with HTTP 422. Missing scenarios, runs, approvals, decisions, demo pages and invalid/missing audit IDs
return 404. Invalid agent modes, unavailable live models, unknown evaluation variants and a report `format` other
than `markdown` or `sarif` return 400. Visitors' policy writes, kill-switch changes, live-model evaluations and (without an allowance) live-model runs in the public demo return 403, active-run
policy changes or concurrent evaluations return 409, oversized dry-run checks (`args` over 20,000 bytes or
`observed` text over 50,000 bytes) return 413, and run admission overflow or a spent visitor allowance returns 429. Unknown `/api/...` routes
return 404 rather than the dashboard HTML.
