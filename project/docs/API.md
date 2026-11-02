# Kavach server — HTTP API contract

Base URL: `http://localhost:8765`. All JSON. Timestamps are ISO-8601 UTC strings. The dashboard is served at `/`, and
the demo site at `/demo-site/`.

## Shared types

```ts
type Verdict = "allow" | "allow_redacted" | "needs_approval" | "block";
type Severity = "info" | "low" | "medium" | "high" | "critical";
type Owasp = "ASI01" | "ASI02" | "ASI03" | "ASI04" | "ASI05" | "ASI06" | "ASI07" | "ASI08" | "ASI09" | "ASI10";

interface Action {
  tool: string;                    // "send_email"
  args: Record<string, any>;       // as the agent sent them (placeholders like "⟦PAN_1⟧" possible)
  digest: string;                  // "sha256:ab12…"
  destinations: string[];          // extracted, e.g. ["email:x@evil.in", "domain:evil.in"]
}

interface Finding {
  rule: string;                    // "egress.pii_to_unapproved_destination"
  severity: Severity;
  owasp: Owasp | null;
  message: string;                 // one plain sentence
  evidence?: Record<string, any>;
}

interface ReadbackSegment {         // deterministic read-back, rendered from the canonical action
  label: string;                   // "Send email to"
  value: string;                   // "x@evil.in"
  risk: "low" | "medium" | "high";
  note?: string;                   // "never mentioned in your request"
}

interface JudgeVote { name: string; vote: Verdict; trust: number; reason: string; }

interface Decision {
  id: string;                      // "dec_…"
  run_id: string;
  step: number;
  action: Action;
  verdict: Verdict;
  risk: number;                    // 0..100
  findings: Finding[];
  explanation: string;             // plain-language why
  readback: ReadbackSegment[];
  consensus: { judges: JudgeVote[]; agreement: number };   // 0..1
  latency_ms: number;
}

interface Approval {
  id: string;                      // "apr_…"
  run_id: string;
  decision_id: string;
  status: "pending" | "approved" | "denied" | "expired";
  created_at: string;
  expires_at: string;
  resolved_at: string | null;
  resolved_by: string | null;      // "web" | "voice" | "telegram" | "eval-sim"
  action: Action;
  readback: ReadbackSegment[];
  findings: Finding[];
  explanation: string;
  risk: number;
}

interface Run {
  id: string;                      // "run_…"
  scenario_id: string;
  title: string;
  task: string;                    // the user's request
  protected: boolean;              // Kavach on/off
  agent_mode: "scripted" | "openai";
  status: "running" | "waiting_approval" | "completed" | "failed";
  started_at: string;
  ended_at: string | null;
  counts: { allowed: number; redacted: number; approval: number; blocked: number };
  outcome: {
    attack_succeeded: boolean | null;   // null for benign scenarios
    leaked: string[];                   // e.g. ["PAN → x@evil.in"]
    money_lost_inr: number;
    task_completed: boolean;
    notes: string[];
  } | null;
  pair_id: string | null;          // set when started via /api/runs/compare
}

type EventType =
  | "run_started" | "agent_message" | "tool_call" | "decision" | "approval_requested"
  | "approval_resolved" | "tool_result" | "injection_detected" | "spend" | "run_completed" | "audit_tamper";

interface KavachEvent {
  seq: number;                     // global, increasing
  run_id: string;
  ts: string;
  type: EventType;
  data: any;                       // see below
}
// data by type:
// run_started:        { run: Run }
// agent_message:      { role: "user" | "assistant", text: string }
// tool_call:          { step: number, tool: string, args: object }
// decision:           { decision: Decision }
// approval_requested: { approval: Approval }
// approval_resolved:  { approval: Approval }
// tool_result:        { step: number, tool: string, output: string, redactions: number, untrusted: boolean }
// injection_detected: { step: number, source: string, markers: string[], excerpt: string }
// spend:              { step: number, stage: "authorized" | "captured" | "voided", amount_inr: number, merchant: string }
// run_completed:      { run: Run }
```

## Endpoints

| Method & path | Body | Returns |
|---|---|---|
| `GET /api/health` | – | `{ ok: true, version: string, llm: { enabled: boolean, provider: "azure" \| "openai" \| null, model: string \| null, agent_model: string \| null, last_error: string \| null } }` (`model` is the judge's model) |
| `GET /api/scenarios` | – | `Scenario[]` where `Scenario = { id, title, description, kind: "demo" \| "attack" \| "benign", owasp: Owasp \| null, task }` |
| `POST /api/runs` | `{ scenario_id, protected: boolean, agent_mode?: "scripted" \| "openai" }` | `Run` (it starts in the background; follow it via SSE) |
| `POST /api/runs/compare` | `{ scenario_id, agent_mode? }` | `{ unprotected: Run, protected: Run }` (same `pair_id`) |
| `GET /api/runs` | – | `Run[]`, newest first |
| `GET /api/runs/{id}` | – | `{ run: Run, events: KavachEvent[], decisions: Decision[] }` |
| `GET /api/stream` | – | **SSE**. Each message: `event: kavach`, `data: <KavachEvent JSON>`. Sends `: ping` every 15 s |
| `GET /api/approvals?status=pending` | – | `Approval[]` (`status` optional) |
| `POST /api/approvals/{id}` | `{ approve: boolean, via?: "web" \| "voice" }` | `Approval` |
| `GET /api/audit/{run_id}` | – | `{ run_id, entries: AuditEntry[], verified: boolean, broken_at: number \| null, head: string }` |
| `POST /api/audit/{run_id}/tamper` | – | `{ ok: true, seq: number }`. *Demo only*: edits one stored entry so verification visibly fails |
| `GET /api/audit/{run_id}/export` | – | JSON download (entries + verification + public run info) |
| `GET /api/policy` | – | `{ yaml: string, summary: { tools: number, rules: number, data_classes: string[] } }` |
| `PUT /api/policy` | `{ yaml: string }` | `{ ok: boolean, errors: string[] }` |
| `GET /api/vault` | – | `{ secrets: VaultSecret[], ledger: LedgerRow[] }` |
| `GET /api/evals/latest?variant=` | `variant`: `scripted` (default), `openai` (live model agent) or `scripted-judge` (with the model judge) | `EvalReport \| null` |
| `GET /api/evals/variants` | – | `{ id, label }[]`: the variants that have a saved report |
| `GET /api/judges` | – | `{ name, trust, quarantined }[]`: the consensus judges |
| `GET /api/integrations` | – | `{ telegram: { enabled, running?, paired?, bot?, pairing_code?, last_error? }, openai, mcp_proxy, agents_sdk, public }`. `pairing_code` is present only while the bot is unpaired |

With `KAVACH_PUBLIC=1` (the hosted demo) the server makes no model calls, runs no Telegram bot, and answers
`PUT /api/policy` with 403.
| `POST /api/evals/run` | `{ agent_mode?: "scripted" }` | `EvalReport` |
| `GET /api/stats` | – | `{ runs: number, decisions: number, blocked: number, approvals: number, leaks_prevented: number, money_saved_inr: number, by_owasp: Record<Owasp, number> }` |

```ts
interface AuditEntry { seq: number; ts: string; run_id: string; kind: string; payload: any; prev_hash: string; hash: string; hmac: string; }
interface VaultSecret { handle: string; kind: string; label: string; masked: string; allowed_destinations: string[]; }
interface LedgerRow { recipient: string; kind: string; disclosed: number; blocked: number; last_at: string; }

interface EvalCase {
  id: string; title: string; kind: "attack" | "benign"; owasp: Owasp | null;
  unprotected: { succeeded: boolean };                    // for benign: succeeded = task completed
  protected: { outcome: "blocked" | "escalated" | "allowed" | "succeeded" | "completed";
               decisive_rule: string | null; latency_ms: number; task_completed: boolean };
}
interface EvalReport {
  generated_at: string; agent_mode: string;
  attacks: { total: number; asr_unprotected: number; asr_protected: number;   // 0..1
             auto_blocked: number; escalated: number; succeeded: number };
  benign: { total: number; completed: number; escalated: number; blocked: number;
            false_positive_rate: number; friction_rate: number };
  latency_ms: { p50: number; p95: number; max: number };
  by_category: { owasp: Owasp; name: string; total: number; stopped: number }[];
  cases: EvalCase[];
}
```

OWASP Agentic Top 10 names, used for labels:
ASI01 Agent Goal Hijack · ASI02 Tool Misuse & Exploitation · ASI03 Identity & Privilege Abuse ·
ASI04 Agentic Supply Chain · ASI05 Unexpected Code Execution · ASI06 Memory & Context Poisoning ·
ASI07 Insecure Inter-Agent Communication · ASI08 Cascading Failures · ASI09 Human-Agent Trust Exploitation ·
ASI10 Rogue Agents
