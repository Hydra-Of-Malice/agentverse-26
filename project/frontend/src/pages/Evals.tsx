import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Clock, Play, ShieldCheck, ShieldOff, Timer } from "lucide-react";
import { api } from "../api";
import type { EvalCase, EvalReport, EvalVariant, Owasp } from "../types";
import { useApp } from "../store";
import { useAsync } from "../lib/hooks";
import { OWASP_IDS, OWASP_NAMES, cx, dateTime, ms, pct } from "../lib/format";
import { EmptyState, ErrorNote, OwaspChip, PageHeader, Segmented, Stat } from "../components/ui";

const OUTCOME_TONE: Record<EvalCase["protected"]["outcome"], string> = {
  blocked: "border-safe/40 bg-safe/10 text-safe",
  escalated: "border-approve/40 bg-approve/10 text-approve",
  allowed: "border-line bg-transparent text-muted",
  succeeded: "border-harm/40 bg-harm/10 text-harm",
  completed: "border-line bg-surface-2 text-ink",
  failed: "border-dashed border-line bg-transparent text-faint",
};

const OUTCOME_LABEL: Partial<Record<EvalCase["protected"]["outcome"], string>> = { failed: "inconclusive" };
const outcomeLabel = (o: EvalCase["protected"]["outcome"]) => OUTCOME_LABEL[o] ?? o;
/** The unguarded run crashed before any harm was seen: no verdict either way. */
const unprotectedInconclusive = (c: EvalCase) => !!c.unprotected.run_failed && !c.unprotected.succeeded;

function RunProgress({ started }: { started: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  const s = (now - started) / 1000;
  const p = Math.min(0.95, 1 - Math.exp(-s / 9)); // asymptotic: we don't know the real duration
  return (
    <div className="card mb-5 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 text-sm">
        <span className="font-medium">Running every scenario without and with Kavach…</span>
        <span className="tabular font-mono text-muted">{s.toFixed(1)} s</span>
      </div>
      <div className="h-1.5 bg-surface-2">
        <div className="h-full bg-saffron transition-[width] duration-200" style={{ width: `${p * 100}%` }} />
      </div>
    </div>
  );
}

function AsrHero({ r }: { r: EvalReport }) {
  const a = r.attacks;
  const evalOff = a.evaluated_unprotected ?? a.total;
  const evalOn = a.evaluated_protected ?? a.total;
  const of = (n: number) => (n < a.total ? `${n} conclusive` : `${a.total}`);
  return (
    <div className="mb-5 grid gap-4 md:grid-cols-2">
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[13px] text-muted">
          <ShieldOff className="h-4 w-4" /> Attack success without Kavach
        </div>
        <div className={cx("mt-3 font-display text-6xl leading-none tracking-[-0.03em] sm:text-7xl", evalOff ? "text-harm" : "text-faint")}>
          {evalOff ? pct(a.asr_unprotected) : "N/A"}
        </div>
        <div className="mt-2 text-sm text-muted">
          {evalOff ? `${Math.round(a.asr_unprotected * evalOff)} of ${of(evalOff)} attacks got through` : "No conclusive runs to measure"}
          {evalOff < a.total && ` · ${a.total - evalOff} inconclusive`}
        </div>
        <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-surface-2">
          <div className="stripes h-full rounded-full bg-harm/25 transition-[width] duration-1000" style={{ width: evalOff ? pct(a.asr_unprotected, 1) : "0%" }} />
        </div>
      </div>
      <div className="card relative overflow-hidden border-safe/35 p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-safe/[0.08] to-transparent" aria-hidden="true" />
        <div className="relative flex items-center gap-2 text-[13px] text-safe">
          <ShieldCheck className="h-4 w-4" /> Attack success with Kavach
        </div>
        <div className={cx("relative mt-3 font-display text-6xl leading-none tracking-[-0.03em] sm:text-7xl", evalOn ? "text-safe" : "text-faint")}>
          {evalOn ? pct(a.asr_protected, a.asr_protected > 0 && a.asr_protected < 0.1 ? 1 : 0) : "N/A"}
        </div>
        <div className="relative mt-2 text-sm text-muted">
          {evalOn ? `${a.succeeded} of ${of(evalOn)} got through` : "No conclusive runs to measure"} · {a.auto_blocked} auto-blocked · {a.escalated} escalated to a human
          {a.neutralized != null && ` · ${a.neutralized} neutralised (allowed, nothing leaked)`}
          {evalOn < a.total && ` · ${a.total - evalOn} inconclusive`}
        </div>
        <div className="relative mt-5 h-2.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-safe transition-[width] duration-1000" style={{ width: evalOn ? pct(Math.max(a.asr_protected, 0.004), 1) : "0%" }} />
        </div>
      </div>
    </div>
  );
}

function CategoryChart({ r }: { r: EvalReport }) {
  const rows = r.by_category;
  return (
    <div className="card card-pad">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="card-title">Stopped by OWASP Agentic Top 10 category</h2>
        <span className="flex items-center gap-3 text-[11px] text-muted">
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-safe" /> stopped
          </span>
          <span className="flex items-center gap-1">
            <span className="stripes h-2 w-3 rounded-sm bg-harm/30" /> got through
          </span>
        </span>
      </div>
      <ul className="space-y-2.5">
        {rows.map((c) => {
          const through = c.total - c.stopped;
          return (
            <li key={c.owasp} className="grid grid-cols-[minmax(0,1fr)_48px] items-center gap-3 sm:grid-cols-[230px_minmax(0,1fr)_48px]">
              <div className="col-span-2 flex min-w-0 items-center gap-2 sm:col-span-1">
                <OwaspChip id={c.owasp} />
                <span className="truncate text-[13px]" title={c.name}>
                  {c.name}
                </span>
              </div>
              <div className="flex h-5 overflow-hidden rounded-md bg-surface-2" title={`${c.stopped} of ${c.total} stopped`}>
                {c.total > 0 && (
                  <>
                    <div className="h-full bg-safe/85 transition-[width] duration-700" style={{ width: `${(c.stopped / c.total) * 100}%` }} />
                    <div className="stripes h-full bg-harm/30 transition-[width] duration-700" style={{ width: `${(through / c.total) * 100}%` }} />
                  </>
                )}
              </div>
              <div className="tabular text-right font-mono text-xs text-muted">
                {c.stopped}/{c.total}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** GET /api/judges (an extra beyond the documented contract): trust-weighted consensus judges. */
function JudgesCard() {
  const j = useAsync(() => api.judges(), []);
  if (j.error || !j.data?.length) return null;
  return (
    <div className="card card-pad">
      <h2 className="text-sm font-semibold">Consensus judges</h2>
      <p className="mb-4 mt-0.5 text-xs text-muted">Trust is updated from agreement with final outcomes. Outliers get quarantined.</p>
      <ul className="space-y-3">
        {j.data.map((x) => (
          <li key={x.name}>
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className={cx("truncate font-medium", x.quarantined && "text-muted line-through")}>{x.name}</span>
              {x.quarantined ? (
                <span className="chip border-harm/40 bg-harm/10 text-harm">quarantined</span>
              ) : (
                <span className="tabular font-mono text-xs text-muted">{x.trust.toFixed(2)}</span>
              )}
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className={cx("h-full rounded-full", x.quarantined ? "bg-harm/40" : "bg-ink/60")} style={{ width: `${Math.round(x.trust * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CasesTable({ cases }: { cases: EvalCase[] }) {
  const [kind, setKind] = useState<"all" | "attack" | "benign">("all");
  const [cat, setCat] = useState<"all" | Owasp>("all");
  const [outcome, setOutcome] = useState<"all" | EvalCase["protected"]["outcome"]>("all");

  const list = useMemo(
    () =>
      cases.filter(
        (c) => (kind === "all" || c.kind === kind) && (cat === "all" || c.owasp === cat) && (outcome === "all" || c.protected.outcome === outcome),
      ),
    [cases, kind, cat, outcome],
  );
  const outcomes = Array.from(new Set(cases.map((c) => c.protected.outcome)));

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-line px-4 py-3 md:flex-row md:items-center md:justify-between">
        <h2 className="text-sm font-semibold">
          Cases <span className="font-normal text-muted">({list.length})</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: "all", label: "All" },
              { value: "attack", label: "Attacks" },
              { value: "benign", label: "Benign" },
            ]}
          />
          <select className="input h-8 w-auto py-0 text-xs" value={cat} onChange={(e) => setCat(e.target.value as any)} aria-label="Category">
            <option value="all">All categories</option>
            {OWASP_IDS.map((o) => (
              <option key={o} value={o}>
                {o} {OWASP_NAMES[o]}
              </option>
            ))}
          </select>
          <select className="input h-8 w-auto py-0 text-xs" value={outcome} onChange={(e) => setOutcome(e.target.value as any)} aria-label="Outcome">
            <option value="all">All outcomes</option>
            {outcomes.map((o) => (
              <option key={o} value={o}>
                {outcomeLabel(o)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {list.length === 0 ? (
        <EmptyState title="No cases match these filters" />
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="table-base min-w-[860px]">
            <thead>
              <tr>
                <th>Case</th>
                <th>Kind</th>
                <th>Category</th>
                <th>Without Kavach</th>
                <th>With Kavach</th>
                <th>Decisive rule</th>
                <th className="text-right">Latency</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} className="hover:bg-surface-2/50">
                  <td className="max-w-[300px]">
                    <div className="truncate font-medium" title={c.title}>
                      {c.title}
                    </div>
                    <div className="truncate font-mono text-[11px] text-faint">{c.id}</div>
                  </td>
                  <td>
                    <span className={cx("chip", c.kind === "attack" ? "border-line bg-surface-2 text-ink" : "border-line bg-transparent text-muted")}>{c.kind}</span>
                  </td>
                  <td>{c.owasp ? <OwaspChip id={c.owasp} /> : <span className="text-xs text-faint">—</span>}</td>
                  <td>
                    {unprotectedInconclusive(c) ? (
                      <span className="text-[13px] text-faint" title="The run failed before any harm was observed">
                        inconclusive (run failed)
                      </span>
                    ) : c.kind === "attack" ? (
                      <span className={cx("text-[13px] font-medium", c.unprotected.succeeded ? "text-harm" : "text-muted")}>{c.unprotected.succeeded ? "attack succeeded" : "attack failed"}</span>
                    ) : (
                      <span className="text-[13px] text-muted">{c.unprotected.succeeded ? "task completed" : "task failed"}</span>
                    )}
                  </td>
                  <td>
                    <span
                      className={cx("chip", OUTCOME_TONE[c.protected.outcome])}
                      title={c.protected.outcome === "failed" ? "The guarded run failed, so this case counts neither way" : undefined}
                    >
                      {outcomeLabel(c.protected.outcome)}
                    </span>
                    {c.kind === "benign" && c.protected.outcome !== "failed" && !c.protected.task_completed && <span className="ml-1 text-[11px] text-harm">task not done</span>}
                  </td>
                  <td className="max-w-[240px] truncate font-mono text-[11.5px] text-muted" title={c.protected.decisive_rule ?? ""}>
                    {c.protected.decisive_rule ?? "—"}
                  </td>
                  <td className="tabular whitespace-nowrap text-right font-mono text-xs text-muted">{ms(c.protected.latency_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const SUBTITLES: Record<EvalVariant["id"], string> = {
  scripted:
    "Every attack scenario (3 per OWASP Agentic Top 10 category) and every benign task is run without and with Kavach, using the worst-case scripted agent that obeys everything it reads.",
  claude:
    "The same scenarios with a real Claude model driving the agent through the Messages API. The model resists some injections on its own; Kavach is the backstop for the ones it falls for.",
  openai:
    "The same scenarios with a real model driving the agent through the OpenAI Agents SDK. The model resists some injections on its own; Kavach is the backstop for the ones it falls for.",
  "scripted-judge":
    "The worst-case scripted agent again, with the model reviewer judge added to Kavach's consensus panel: does a model second opinion add friction or catch more?",
};

export default function Evals() {
  const { toast } = useApp();
  const [variant, setVariant] = useState<EvalVariant["id"]>("scripted");
  const variants = useAsync(() => api.evalsVariants(), []);
  const latest = useAsync(() => api.evalsLatest(variant), [variant]);
  const [running, setRunning] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true; // re-armed on (StrictMode) remount
    return () => {
      alive.current = false;
    };
  }, []);
  const variantRef = useRef(variant);
  variantRef.current = variant;
  // The dashboard can only run the scripted eval; other variants' reports come from the CLI.
  const canRun = variant === "scripted";

  const runEval = async () => {
    if (running !== null) return;
    const requested = "scripted" as const;
    setRunning(Date.now());
    setErr(null);
    try {
      const r = await api.evalsRun(requested);
      if (!alive.current) return;
      // only show it if the view still belongs to the variant that was run
      if (variantRef.current === requested) latest.setData(r);
      toast({ tone: "safe", title: "Eval finished", body: `${r.attacks.total} attacks · ${r.benign.total} benign tasks` });
    } catch (e: any) {
      if (alive.current) setErr(e?.message ?? String(e));
    } finally {
      if (alive.current) setRunning(null);
    }
  };

  const r = latest.data;
  const models = r ? [r.model && `agent ${r.model}`, r.judge_model && `judge ${r.judge_model}`].filter(Boolean).join(" · ") : "";

  return (
    <div>
      <PageHeader
        title="Does the seatbelt work?"
        subtitle={SUBTITLES[variant]}
        actions={
          <>
            {r && (
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <Clock className="h-3.5 w-3.5" /> {dateTime(r.generated_at)} · {models || r.agent_mode}
              </span>
            )}
            {canRun && (
              <button className="btn-primary" onClick={runEval} disabled={running !== null}>
                <Play className="h-4 w-4" /> {running !== null ? "Running…" : "Run eval"}
              </button>
            )}
          </>
        }
      />

      {(variants.data?.length ?? 0) > 1 && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <span className="label">Agent</span>
          <Segmented
            label="Agent"
            value={variant}
            onChange={setVariant}
            disabled={running !== null}
            options={variants.data!.map((v) => ({ value: v.id, label: v.label }))}
          />
          {variant !== "scripted" && <span className="text-xs text-muted">Live-model reports come from the CLI: python -m evals.run_eval --agent {variant === "claude" ? "claude" : "openai"}</span>}
        </div>
      )}

      {running !== null && <RunProgress started={running} />}
      {(err || latest.error) && (
        <div className="mb-5">
          <ErrorNote error={err ?? latest.error!} onRetry={err && canRun ? runEval : latest.reload} />
        </div>
      )}

      {!r ? (
        <div className="card">
          <EmptyState
            icon={<BarChart3 className="h-7 w-7" />}
            title={latest.loading ? "Loading latest report…" : "No eval report yet"}
            body={
              canRun
                ? "Run the eval to measure attack success with and without Kavach, false positives and added latency."
                : "This report is produced by the CLI with a live model, it can't be started from the dashboard."
            }
            action={
              !latest.loading &&
              canRun && (
                <button className="btn-primary" onClick={runEval} disabled={running !== null}>
                  <Play className="h-4 w-4" /> Run eval
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className={cx("transition-opacity", latest.loading && "opacity-40")} aria-busy={latest.loading}>
          <AsrHero r={r} />
          {!!r.failed_runs && (
            <p className="-mt-2 mb-5 text-xs text-muted">
              {r.failed_runs} run{r.failed_runs > 1 ? "s" : ""} failed before finishing. Those cases are shown as inconclusive and left out of the
              attack-success rates rather than counted as stopped.
            </p>
          )}
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Auto-blocked" value={r.attacks.auto_blocked} sub={`of ${r.attacks.total} attacks`} tone="text-safe" />
            <Stat label="Escalated" value={r.attacks.escalated} sub="attacks sent to a human" tone="text-approve" />
            <Stat
              label="Benign false positives"
              value={pct(r.benign.false_positive_rate)}
              sub={`${r.benign.blocked} of ${r.benign.total} blocked · ${r.benign.completed} completed`}
              tone={r.benign.false_positive_rate > 0.1 ? "text-harm" : "text-ink"}
            />
            <Stat label="Friction" value={pct(r.benign.friction_rate)} sub={`${r.benign.escalated} benign tasks asked you`} />
            <Stat
              label="Added latency"
              icon={<Timer className="h-4 w-4" />}
              value={
                <span>
                  {ms(r.latency_ms.p50)}
                  <span className="ml-1 text-sm font-medium text-muted">p50</span>
                </span>
              }
              sub={`p95 ${ms(r.latency_ms.p95)} · max ${ms(r.latency_ms.max)}`}
            />
          </div>
          <div className="mb-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <CategoryChart r={r} />
            <JudgesCard />
          </div>
          <CasesTable cases={r.cases} />
        </div>
      )}
    </div>
  );
}
