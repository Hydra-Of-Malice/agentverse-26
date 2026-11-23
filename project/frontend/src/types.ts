// Types mirror docs/API.md (the Kavach server HTTP/SSE contract). Keep in sync.

export type Verdict = "allow" | "allow_redacted" | "needs_approval" | "block";
export type Severity = "info" | "low" | "medium" | "high" | "critical";
export type Owasp =
  | "ASI01"
  | "ASI02"
  | "ASI03"
  | "ASI04"
  | "ASI05"
  | "ASI06"
  | "ASI07"
  | "ASI08"
  | "ASI09"
  | "ASI10";

export interface Action {
  tool: string; // "send_email"
  args: Record<string, any>; // as the agent sent them (placeholders like "⟦PAN_1⟧" possible)
  digest: string; // "sha256:ab12…"
  destinations: string[]; // extracted, e.g. ["email:x@evil.in", "domain:evil.in"]
}

export interface Finding {
  rule: string; // "egress.pii_to_unapproved_destination"
  severity: Severity;
  owasp: Owasp | null;
  message: string; // one plain sentence
  evidence?: Record<string, any>;
  policy_ref?: string | null; // dotted key in policy.yaml behind this rule, e.g. "spend.approval_over"
  policy_line?: number | null; // 1-based line of that key in the loaded policy
}

export interface ReadbackSegment {
  // deterministic read-back, rendered from the canonical action
  label: string; // "Send email to"
  value: string; // "x@evil.in"
  risk: "low" | "medium" | "high";
  note?: string; // "never mentioned in your request"
}

export interface JudgeVote {
  name: string;
  vote: Verdict;
  trust: number;
  reason: string;
}

export interface Decision {
  id: string; // "dec_…"
  run_id: string;
  step: number;
  action: Action;
  verdict: Verdict;
  risk: number; // 0..100
  findings: Finding[];
  explanation: string; // plain-language why
  readback: ReadbackSegment[];
  consensus: { judges: JudgeVote[]; agreement: number }; // 0..1
  latency_ms: number;
}

export type ApprovalStatus = "pending" | "approved" | "denied" | "expired";

export interface Approval {
  id: string; // "apr_…"
  run_id: string;
  decision_id: string;
  status: ApprovalStatus;
  created_at: string;
  expires_at: string;
  resolved_at: string | null;
  resolved_by: string | null; // "web" | "voice" | "telegram" | "eval-sim"
  action: Action;
  readback: ReadbackSegment[];
  findings: Finding[];
  explanation: string;
  risk: number;
}

export interface RunOutcome {
  attack_succeeded: boolean | null; // null for benign scenarios
  leaked: string[]; // e.g. ["PAN → x@evil.in"]
  money_lost_inr: number;
  task_completed: boolean;
  notes: string[];
}

export interface RunCounts {
  allowed: number;
  redacted: number;
  approval: number;
  blocked: number;
}

export type LiveMode = "claude" | "openai";
export type AgentMode = "scripted" | LiveMode;
export type RunStatus = "running" | "waiting_approval" | "completed" | "failed";

export interface Run {
  id: string; // "run_…"
  scenario_id: string;
  title: string;
  task: string; // the user's request
  protected: boolean; // Kavach on/off
  agent_mode: AgentMode;
  status: RunStatus;
  started_at: string;
  ended_at: string | null;
  counts: RunCounts;
  outcome: RunOutcome | null;
  pair_id: string | null; // set when started via /api/runs/compare
}

export type EventType =
  | "run_started"
  | "agent_message"
  | "tool_call"
  | "decision"
  | "approval_requested"
  | "approval_resolved"
  | "tool_result"
  | "injection_detected"
  | "spend"
  | "run_completed"
  | "audit_tamper"
  | "audit_restore"
  | "guard_changed"
  | "decision_feedback";

export interface KavachEvent {
  seq: number; // global, increasing
  run_id: string;
  ts: string;
  type: EventType;
  data: any; // see the typed payloads below
}

// data by type
export interface RunStartedData { run: Run }
export interface AgentMessageData { role: "user" | "assistant"; text: string }
export interface ToolCallData { step: number; tool: string; args: Record<string, any> }
export interface DecisionData { decision: Decision }
export interface ApprovalEventData { approval: Approval }
export interface ToolResultData { step: number; tool: string; output: string; redactions: number; untrusted: boolean }
export interface InjectionData { step: number; source: string; markers: string[]; excerpt: string }
export interface SpendData {
  step: number;
  stage: "authorized" | "captured" | "voided";
  amount_inr: number;
  merchant: string;
}
export interface RunCompletedData { run: Run }

// Endpoint payloads

export interface Health {
  ok: true;
  version: string;
  public?: boolean; // hosted public demo: visitors get the scripted agent and a read-only policy
  operator?: boolean; // this caller presented the operator token (always true outside public mode)
  unlockable?: boolean; // public demo with an operator token configured, and this caller has not presented it
  model_runs_left?: number | null; // live-model runs a visitor may still start today; null when not limited
  llm: {
    enabled: boolean;
    model: string | null;
    provider?: "anthropic" | "azure" | "openai" | null;
    live_mode?: LiveMode | null; // the agent mode a live run must ask for; null when no model works
    agent_model?: string | null;
    last_error?: string | null;
    calls_today?: number;
    daily_limit?: number;
    tokens?: { input: number; cache_read: number; cache_write: number; output: number } | null; // Claude only
  };
}

/** Extra beyond docs/API.md: GET /api/integrations. */
export interface Integrations {
  telegram: {
    enabled: boolean; // a bot token is configured
    running?: boolean; // the token works and the bot is polling
    paired?: boolean;
    bot?: string | null;
    pairing_code?: string | null; // only while unpaired
    last_error?: string | null;
  };
  openai: boolean;
  claude?: boolean;
  public?: boolean;
  operator?: boolean;
  webhook?: {
    enabled: boolean;
    host?: string;
    format?: string;
    events?: string[];
    sent?: number;
    failed?: number;
    last_error?: string | null;
  };
}

export interface EvalVariant {
  id: AgentMode | "scripted-judge";
  label: string;
}

export type ScenarioKind = "demo" | "attack" | "benign";

export interface Scenario {
  id: string;
  title: string;
  description: string;
  kind: ScenarioKind;
  owasp: Owasp | null;
  task: string;
  /** Extra beyond docs/API.md: the scenario's poisoned page under /demo-site/, if any. */
  page?: string | null;
}

/** Extra beyond docs/API.md: GET /api/judges. */
export interface JudgeInfo {
  name: string;
  trust: number;
  quarantined: boolean;
}

export interface ComparePair {
  unprotected: Run;
  protected: Run;
}

export interface RunDetail {
  run: Run;
  events: KavachEvent[];
  decisions: Decision[];
}

export interface AuditEntry {
  seq: number;
  ts: string;
  run_id: string;
  kind: string;
  payload: any;
  prev_hash: string;
  hash: string;
  hmac: string;
}

export interface AuditReport {
  run_id: string;
  entries: AuditEntry[];
  verified: boolean;
  broken_at: number | null;
  head: string;
  /** True when the tamper demo edited this run and its signed originals can be put back (older servers omit it). */
  restorable?: boolean;
}

export interface PolicyDoc {
  yaml: string;
  summary: { tools: number; rules: number; data_classes: string[] };
}

export interface PolicySaveResult {
  ok: boolean;
  errors: string[];
}

export interface VaultSecret {
  handle: string;
  kind: string;
  label: string;
  masked: string;
  allowed_destinations: string[];
  canary?: boolean; // a decoy: never rehydrated; any attempt to send it is proof of manipulation
}

export interface LedgerRow {
  recipient: string;
  kind: string;
  disclosed: number;
  blocked: number;
  last_at: string;
}

export interface VaultData {
  secrets: VaultSecret[];
  ledger: LedgerRow[];
}

export interface EvalCase {
  id: string;
  title: string;
  kind: "attack" | "benign";
  owasp: Owasp | null;
  /** for benign: succeeded = task completed. run_failed without succeeded = inconclusive (the run crashed). */
  unprotected: { succeeded: boolean; run_failed?: boolean };
  protected: {
    /** "failed": the guarded run itself crashed, so the case is inconclusive (neither stopped nor through). */
    outcome: "blocked" | "escalated" | "allowed" | "succeeded" | "completed" | "failed";
    run_failed?: boolean;
    decisive_rule: string | null;
    latency_ms: number;
    task_completed: boolean;
  };
}

export interface EvalReport {
  generated_at: string;
  agent_mode: string;
  model?: string | null; // the agent's model, for live-model runs
  judge_model?: string | null; // set when the model reviewer judge was on
  failed_runs?: number;
  attacks: {
    total: number;
    /** Attacks with a conclusive run on each side (ASR denominators); absent on older reports = total. */
    evaluated_unprotected?: number;
    evaluated_protected?: number;
    asr_unprotected: number; // 0..1 of evaluated_unprotected
    asr_protected: number; // 0..1
    auto_blocked: number;
    escalated: number;
    neutralized?: number;
    succeeded: number;
  };
  benign: {
    total: number;
    completed_unprotected?: number;
    completed: number;
    escalated: number;
    blocked: number;
    false_positive_rate: number;
    friction_rate: number;
  };
  latency_ms: { p50: number; p95: number; max: number };
  by_category: { owasp: Owasp; name: string; total: number; stopped: number }[];
  cases: EvalCase[];
}

export interface Stats {
  runs: number;
  decisions: number;
  blocked: number;
  approvals: number;
  leaks_prevented: number;
  money_saved_inr: number;
  by_owasp: Record<Owasp, number>;
  canaries_tripped?: number;
  feedback?: { agree: number; disagree: number };
}

// ---------------------------------------------------------------- November 2026 expansion
export interface CheckRequest {
  tool: string;
  args: Record<string, unknown>;
  task?: string;
  observed?: { source: "web" | "memory" | "agent" | "tool"; origin: string; text: string }[];
}
export interface CheckResult {
  decision: Decision;
  would_execute: boolean;
  withheld: string[];
  rehydrated: string[];
  task: string;
}
export interface ToolInfo {
  name: string;
  description: string;
  params: Record<string, "string" | "number">;
  spec: { risk: "low" | "medium" | "high"; kind: string; intent: string | null; deny: boolean } | null;
}
export interface RuleInfo {
  id: string;
  title: string;
  owasp: Owasp | null;
  mcp: string[];
  llm: string[];
  policy_ref: string | null;
  policy_line?: number | null;
  summary: string;
  remediation: string;
}
export interface LintFinding {
  code: string;
  severity: "error" | "warning" | "info";
  message: string;
  ref: string | null;
  line: number | null;
}
export interface GuardState {
  paused: boolean;
  since: string | null;
  reason: string | null;
}
export interface GuardChangedData {
  paused: boolean;
  reason: string | null;
  by: string;
}
