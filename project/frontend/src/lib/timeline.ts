import type {
  Approval,
  Decision,
  InjectionData,
  KavachEvent,
  Run,
  RunCounts,
  SpendData,
  ToolResultData,
} from "../types";

export interface StepItem {
  kind: "step";
  key: string;
  seq: number;
  ts: string;
  step: number;
  tool: string;
  args: Record<string, any>;
  decision?: Decision;
  approvals: Approval[];
  result?: ToolResultData;
  injections: InjectionData[];
  spends: (SpendData & { ts: string })[];
}

export type TimelineItem =
  | { kind: "message"; key: string; seq: number; ts: string; role: "user" | "assistant"; text: string }
  | StepItem
  | { kind: "started"; key: string; seq: number; ts: string; run: Run }
  | { kind: "completed"; key: string; seq: number; ts: string; run: Run }
  | { kind: "tamper"; key: string; seq: number; ts: string; data: any };

export interface RunView {
  items: TimelineItem[];
  run: Run | null; // latest snapshot seen in events
  decisions: Decision[];
  counts: RunCounts; // live, derived from decisions
  toolCalls: number;
  pendingApproval: Approval | null;
  browseUrl: string | null;
  injections: InjectionData[];
  lastStep: number;
  completed: boolean;
}

export function buildRunView(events: KavachEvent[], base?: Run | null): RunView {
  const items: TimelineItem[] = [];
  const steps = new Map<number, StepItem>();
  const decisionStep = new Map<string, number>();
  const decisions: Decision[] = [];
  const approvals = new Map<string, Approval>();
  const injections: InjectionData[] = [];
  let run: Run | null = base ?? null;
  let browseUrl: string | null = null;
  let lastStep = 0;
  let completed = false;
  let toolCalls = 0;

  const stepFor = (n: number, e: KavachEvent, tool = "", args: Record<string, any> = {}): StepItem => {
    let s = steps.get(n);
    if (!s) {
      s = { kind: "step", key: `s${n}-${e.seq}`, seq: e.seq, ts: e.ts, step: n, tool, args, approvals: [], injections: [], spends: [] };
      steps.set(n, s);
      items.push(s);
    }
    return s;
  };

  for (const e of events) {
    const d = e.data ?? {};
    switch (e.type) {
      case "run_started":
        if (d.run) run = d.run;
        items.push({ kind: "started", key: `st-${e.seq}`, seq: e.seq, ts: e.ts, run: d.run });
        break;
      case "agent_message":
        items.push({ kind: "message", key: `m-${e.seq}`, seq: e.seq, ts: e.ts, role: d.role, text: d.text });
        break;
      case "tool_call": {
        toolCalls++;
        const s = steps.get(d.step);
        if (s && s.tool && s.result) {
          // a step number reused after completion: start a fresh card
          const fresh: StepItem = { kind: "step", key: `s${d.step}-${e.seq}`, seq: e.seq, ts: e.ts, step: d.step, tool: d.tool, args: d.args ?? {}, approvals: [], injections: [], spends: [] };
          steps.set(d.step, fresh);
          items.push(fresh);
        } else {
          const it = stepFor(d.step, e, d.tool, d.args ?? {});
          it.tool = d.tool;
          it.args = d.args ?? {};
        }
        lastStep = Math.max(lastStep, d.step ?? 0);
        if (d.tool === "browse" && typeof d.args?.url === "string" && !browseUrl) browseUrl = d.args.url;
        break;
      }
      case "decision": {
        const dec: Decision | undefined = d.decision;
        if (!dec) break;
        decisions.push(dec);
        decisionStep.set(dec.id, dec.step);
        const it = stepFor(dec.step, e, dec.action?.tool, dec.action?.args);
        it.decision = dec;
        break;
      }
      case "approval_requested":
      case "approval_resolved": {
        const a: Approval | undefined = d.approval;
        if (!a) break;
        approvals.set(a.id, a);
        const n = decisionStep.get(a.decision_id) ?? lastStep;
        const it = stepFor(n, e, a.action?.tool, a.action?.args);
        const i = it.approvals.findIndex((x) => x.id === a.id);
        if (i >= 0) it.approvals[i] = a;
        else it.approvals.push(a);
        break;
      }
      case "tool_result": {
        const it = stepFor(d.step, e, d.tool);
        it.result = d;
        break;
      }
      case "injection_detected": {
        injections.push(d);
        const it = stepFor(d.step, e);
        it.injections.push(d);
        break;
      }
      case "spend": {
        const it = stepFor(d.step, e, "pay");
        it.spends.push({ ...d, ts: e.ts });
        break;
      }
      case "run_completed":
        if (d.run) run = d.run;
        completed = true;
        items.push({ kind: "completed", key: `c-${e.seq}`, seq: e.seq, ts: e.ts, run: d.run });
        break;
      case "audit_tamper":
        items.push({ kind: "tamper", key: `t-${e.seq}`, seq: e.seq, ts: e.ts, data: d });
        break;
    }
  }

  const counts: RunCounts = { allowed: 0, redacted: 0, approval: 0, blocked: 0 };
  for (const dec of decisions) {
    if (dec.verdict === "allow") counts.allowed++;
    else if (dec.verdict === "allow_redacted") counts.redacted++;
    else if (dec.verdict === "needs_approval") counts.approval++;
    else if (dec.verdict === "block") counts.blocked++;
  }
  if (run?.status === "completed" && run.counts) Object.assign(counts, run.counts);
  if (run && (run.status === "completed" || run.status === "failed")) completed = true;

  const pendingApproval = Array.from(approvals.values()).find((a) => a.status === "pending") ?? null;

  return { items, run, decisions, counts, toolCalls, pendingApproval, browseUrl, injections, lastStep, completed };
}
