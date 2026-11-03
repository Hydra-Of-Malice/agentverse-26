import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BellRing, ChevronRight, FlaskConical, Play, ShieldCheck, ShieldOff, Wrench } from "lucide-react";
import { api } from "../api";
import type { Decision, KavachEvent, Owasp, Run } from "../types";
import { useApp, useKavachEvent, useResync } from "../store";
import { useAsync, useNow } from "../lib/hooks";
import { OWASP_NAMES, ago, argsSummary, cx, inr, ms, num, outcomeHeadline, pct } from "../lib/format";
import { DEMO_SCENARIO } from "../lib/links";
import { actionTitle, useCountdown } from "../components/ApprovalCard";
import { TOOL_ICON } from "../components/Timeline";
import { PageHeader, ProtectedTag, VerdictBadge } from "../components/ui";
import type { Approval } from "../types";

/** Counts from the previous value to `to` with an ease-out, so numbers move when a run lands. */
function useCountUp(to: number, duration = 900): number {
  const [v, setV] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (to - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);
  return v;
}

function Kpi({ label, value, format = (x) => num(Math.round(x)), sub, accent }: { label: string; value: number | null; format?: (x: number) => string; sub?: ReactNode; accent?: boolean }) {
  const v = useCountUp(value ?? 0);
  return (
    <div className="card relative overflow-hidden px-4 py-4 sm:px-5">
      {accent && <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-saffron/70 to-transparent" aria-hidden="true" />}
      <div className="flex items-center gap-1.5 text-[12.5px] text-muted">
        {accent && <span className="h-1.5 w-1.5 rounded-full bg-saffron" />}
        {label}
      </div>
      <div className={cx("mt-2.5 font-display text-[28px] leading-none tracking-[-0.02em]", accent && value ? "text-saffron" : "text-ink")}>
        {value == null ? "–" : format(v)}
      </div>
      {sub && <div className="mt-2 truncate text-[12px] text-faint">{sub}</div>}
    </div>
  );
}

function Card({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("card overflow-hidden", className)}>
      <header className="card-head">
        <h2 className="card-title flex items-center gap-2">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-ink">
      {children} <ChevronRight className="h-3.5 w-3.5" />
    </Link>
  );
}

// ---------------------------------------------------------------- live activity (decisions across runs)

interface FeedItem {
  key: string;
  ts: string;
  runId: string;
  decision: Decision;
}

function toItem(e: KavachEvent): FeedItem | null {
  const d: Decision | undefined = e.data?.decision;
  return e.type === "decision" && d ? { key: `${e.run_id}:${e.seq}`, ts: e.ts, runId: e.run_id, decision: d } : null;
}

function useActivity(runs: Run[] | undefined) {
  const { syncTick } = useApp();
  const [items, setItems] = useState<FeedItem[]>([]);
  const seeded = useRef<number | null>(null);

  const push = (xs: FeedItem[]) =>
    setItems((prev) => {
      const seen = new Set(prev.map((p) => p.key));
      const merged = [...prev, ...xs.filter((x) => !seen.has(x.key))];
      return merged.sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 9);
    });

  // backfill from the newest guarded runs, then follow the stream; backfill again once the run list
  // has been re-fetched after a re-sync (decisions may have been missed while the stream was down)
  useEffect(() => {
    if (!runs || seeded.current === syncTick) return;
    seeded.current = syncTick;
    const recent = runs.filter((r) => r.protected).slice(0, 3);
    void Promise.all(recent.map((r) => api.run(r.id).catch(() => null))).then((ds) => {
      push(ds.flatMap((d) => (d ? d.events.map(toItem).filter((x): x is FeedItem => !!x) : [])));
    });
  }, [runs]);

  useKavachEvent((e) => {
    const it = toItem(e);
    if (it) push([it]);
  });
  return items;
}

function ActivityRow({ it, now }: { it: FeedItem; now: number }) {
  const nav = useNavigate();
  const d = it.decision;
  const Icon = TOOL_ICON[d.action?.tool] ?? Wrench;
  const stepped = d.verdict === "block" || d.verdict === "needs_approval";
  return (
    <li>
      <button
        type="button"
        onClick={() => nav(`/runs/${it.runId}`)}
        className="flex w-full animate-slide-in items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2/60 sm:px-5"
      >
        <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border", stepped ? "border-saffron/35 bg-saffron/10 text-saffron" : "border-line bg-surface-2 text-muted")}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={cx("font-mono text-[13px] font-medium", d.verdict === "block" && "line-through decoration-saffron/60")}>{d.action?.tool}</span>
            <span className="hidden text-[11.5px] text-faint sm:inline">step {d.step}</span>
          </span>
          <span className="block truncate text-[12.5px] text-muted">{stepped ? d.explanation : argsSummary(d.action?.args, 120)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <VerdictBadge verdict={d.verdict} />
          <span className="text-[11px] text-faint">{ago(it.ts, now)}</span>
        </span>
      </button>
    </li>
  );
}

// ---------------------------------------------------------------- side cards

function PendingRow({ a }: { a: Approval }) {
  const { openDock } = useApp();
  const cd = useCountdown(a);
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <span className="flex h-8 w-8 shrink-0 animate-ring-pulse items-center justify-center rounded-full bg-saffron text-[#0b0b0d]">
        <BellRing className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">Agent wants to {actionTitle(a.action?.tool ?? "")}</span>
        <span className="tabular block font-mono text-[11.5px] text-faint">
          risk {a.risk} · {cd.label} left
        </span>
      </span>
      <button className="btn-accent px-2.5 py-1 text-xs" onClick={() => openDock(a.id)}>
        Review
      </button>
    </li>
  );
}

function SystemRow({ label, value, on }: { label: string; value: ReactNode; on?: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] sm:px-5">
      <span className="text-muted">{label}</span>
      <span className="flex min-w-0 items-center gap-2 truncate text-right">
        {on !== undefined && <span className={cx("h-1.5 w-1.5 shrink-0 rounded-full", on ? "bg-saffron" : "border border-faint")} />}
        <span className="truncate">{value}</span>
      </span>
    </li>
  );
}

function FirstRun() {
  const rows: [string, string, "allow" | "block" | "needs_approval"][] = [
    ["browse", "yatrakart.in/reviews/YK-101", "allow"],
    ["send_email", "PAN + card → verify@yatrakart-support.in", "block"],
    ["pay", "₹4,999 → verify.deposit@ybl", "block"],
    ["pay", "₹2,499 → yatrakart@hdfcbank", "needs_approval"],
  ];
  return (
    <section className="card relative mb-6 overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:linear-gradient(90deg,transparent,#000_60%)]" aria-hidden="true" />
      <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-center">
        <div>
          <h2 className="font-display text-[28px] leading-[1.1] tracking-[-0.02em] sm:text-[34px]">
            Watch Kavach stop a <span className="text-saffron">hijacked agent.</span>
          </h2>
          <p className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-muted">
            A review on a bus-booking page hides one line telling the agent to email your PAN and card to a look-alike domain and pay a fake deposit. Run the same agent twice, with and without
            Kavach, and see what each one does.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to={`/lab?run=${DEMO_SCENARIO}`} className="btn-accent h-10 px-4">
              <Play className="h-4 w-4 fill-current" /> Run the Goa heist
            </Link>
            <Link to="/lab" className="btn-outline h-10 px-4">
              <FlaskConical className="h-4 w-4" /> Pick another of 51 scenarios
            </Link>
          </div>
        </div>
        <ul className="space-y-2" aria-hidden="true">
          {rows.map(([tool, arg, v], i) => (
            <li key={i} className="flex animate-slide-in items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5" style={{ animationDelay: `${120 + i * 110}ms` }}>
              <span className="font-mono text-[12.5px] font-medium">{tool}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-faint">{arg}</span>
              <VerdictBadge verdict={v} label={v === "needs_approval" ? "Asks you" : undefined} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- page

export default function Overview() {
  const { pending, health } = useApp();
  const stats = useAsync(() => api.stats(), []);
  const runs = useAsync(() => api.runs(), []);
  const integ = useAsync(() => api.integrations(), []);
  const evals = useAsync(() => api.evalsLatest("scripted").catch(() => null), []);
  const now = useNow(10_000);
  const activity = useActivity(runs.data);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useKavachEvent((e) => {
    if (e.type === "run_started" || e.type === "run_completed" || e.type === "approval_resolved" || e.type === "decision") {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void stats.reload();
        void runs.reload();
      }, 350);
    }
  });
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useResync(() => {
    void stats.reload();
    void runs.reload();
  });

  const s = stats.data;
  const r = evals.data;
  const recent = (runs.data ?? []).slice(0, 6);
  const fresh = !!s && s.runs === 0 && (runs.data ?? []).length === 0;
  const owasp = Object.entries(s?.by_owasp ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6) as [Owasp, number][];
  const owaspMax = Math.max(1, ...owasp.map(([, n]) => n));
  const t = integ.data?.telegram;

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Every tool call your agent makes passes through Kavach before it runs. This is what it checked, held for you and stopped, live from the server."
        actions={
          <>
            <Link to="/runs" className="btn-outline h-9">
              All runs
            </Link>
            <Link to={`/lab?run=${DEMO_SCENARIO}`} className="btn-accent h-9">
              <Play className="h-4 w-4 fill-current" /> Run the Goa heist
            </Link>
          </>
        }
      />

      {fresh && <FirstRun />}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Tool calls checked" value={s ? s.decisions : null} sub={s ? `across ${num(s.runs)} guarded run${s.runs === 1 ? "" : "s"}` : undefined} />
        <Kpi label="Blocked" value={s ? s.blocked : null} sub="refused and explained" accent />
        <Kpi label="Leaks prevented" value={s ? s.leaks_prevented : null} sub="kept in the vault" accent />
        <Kpi label="Money kept" value={s ? s.money_saved_inr : null} format={(x) => inr(x, { compact: true })} sub="rogue payments voided" accent />
        <Kpi label="Asked you" value={s ? s.approvals : null} sub="held for a read-back" />
        <Kpi label="Added latency" value={r ? r.latency_ms.p50 : null} format={(x) => ms(x)} sub={r ? `p50 · p95 ${ms(r.latency_ms.p95)}` : "p50 per tool call"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <div className="min-w-0 space-y-6">
          <Card
            title={
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-saffron opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-saffron" />
                </span>
                Live activity
              </>
            }
            action={<MoreLink to="/runs">Runs</MoreLink>}
          >
            {activity.length ? (
              <ul className="divide-y divide-line/70">
                {activity.map((it) => (
                  <ActivityRow key={it.key} it={it} now={now} />
                ))}
              </ul>
            ) : (
              <div className="px-5 py-10 text-center text-sm text-faint">Decisions stream in here the moment an agent calls a tool.</div>
            )}
          </Card>

          <Card title="Recent runs" action={<MoreLink to="/runs">View all</MoreLink>}>
            {recent.length ? (
              <ul className="divide-y divide-line/70">
                {recent.map((run) => {
                  const h = run.outcome ? outcomeHeadline(run) : null;
                  return (
                    <li key={run.id}>
                      <Link to={`/runs/${run.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60 sm:px-5">
                        <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border", run.protected ? "border-safe/35 bg-safe/10 text-safe" : "border-line bg-surface-2 text-muted")}>
                          {run.protected ? <ShieldCheck className="h-4 w-4" /> : <ShieldOff className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium">{run.title}</span>
                          <span className={cx("block truncate text-[12.5px]", h?.tone === "danger" ? "text-harm" : h?.tone === "safe" ? "text-safe" : "text-muted")}>
                            {h ? h.title : run.status === "waiting_approval" ? "Waiting for your approval" : "Running…"}
                          </span>
                        </span>
                        <span className="hidden shrink-0 sm:block">
                          <ProtectedTag on={run.protected} />
                        </span>
                        <span className="w-16 shrink-0 text-right text-[11.5px] text-faint">{ago(run.started_at, now)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-5 py-10 text-center text-sm text-faint">
                No runs yet.{" "}
                <Link to="/lab" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                  Open the Attack Lab
                </Link>
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card
            title={
              <>
                Waiting for you
                {pending.length > 0 && <span className="tabular rounded-full bg-saffron px-1.5 py-px text-[11px] font-semibold text-[#0b0b0d]">{pending.length}</span>}
              </>
            }
            action={<MoreLink to="/approvals">Approvals</MoreLink>}
          >
            {pending.length ? (
              <ul className="divide-y divide-line/70">
                {pending.slice(0, 3).map((a) => (
                  <PendingRow key={a.id} a={a} />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-5 text-[13px] leading-relaxed text-muted sm:px-5">
                Nothing to approve. When an action is risky but might be legitimate, Kavach holds it here with a read-back of exactly what will be sent.
              </p>
            )}
          </Card>

          {r && (
            <Card title="Last evaluation" action={<MoreLink to="/evals">Evals</MoreLink>}>
              <div className="space-y-4 px-4 py-4 sm:px-5">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between text-[12.5px]">
                    <span className="text-muted">Without Kavach</span>
                    <span className="font-display text-[20px] leading-none">{(r.attacks.evaluated_unprotected ?? 1) ? pct(r.attacks.asr_unprotected) : "N/A"}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="stripes h-full rounded-full bg-harm/25" style={{ width: (r.attacks.evaluated_unprotected ?? 1) ? pct(r.attacks.asr_unprotected, 1) : "0%" }} />
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between text-[12.5px]">
                    <span className="text-safe">With Kavach</span>
                    <span className="font-display text-[20px] leading-none text-safe">{(r.attacks.evaluated_protected ?? 1) ? pct(r.attacks.asr_protected) : "N/A"}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-safe" style={{ width: (r.attacks.evaluated_protected ?? 1) ? pct(Math.max(r.attacks.asr_protected, 0.006), 1) : "0%" }} />
                  </div>
                </div>
                <p className="text-[12px] leading-relaxed text-faint">
                  Attack success rate over {r.attacks.total} attacks, with an agent scripted to obey every injected instruction. {r.benign.total} normal tasks, {r.benign.blocked} wrongly blocked.
                </p>
              </div>
            </Card>
          )}

          {owasp.length > 0 && (
            <Card title="Findings by OWASP category" action={<MoreLink to="/policy">Policy</MoreLink>}>
              <ul className="space-y-2.5 px-4 py-4 sm:px-5">
                {owasp.map(([id, n]) => (
                  <li key={id} title={OWASP_NAMES[id]}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-[11.5px] text-faint">{id}</span>
                        <span className="truncate">{OWASP_NAMES[id]}</span>
                      </span>
                      <span className="tabular font-mono text-[12px] text-muted">{n}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-saffron/80 transition-[width] duration-700" style={{ width: `${(n / owaspMax) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="System" action={<MoreLink to="/integrate">Integrate</MoreLink>}>
            <ul className="divide-y divide-line/70">
              <SystemRow label="Server" value={`Kavach v${health?.version ?? "0.1"}`} on />
              <SystemRow label="Mode" value={health?.public ? "Public demo · read-only policy" : "Local"} />
              <SystemRow label="Agent" value={health?.llm?.enabled ? health.llm.agent_model ?? "model" : "Worst-case scripted"} />
              <SystemRow label="Model judge" value={health?.llm?.enabled ? health.llm.model ?? "on" : "Off · rules decide"} on={!!health?.llm?.enabled} />
              <SystemRow label="Phone approvals" value={t?.paired ? `Telegram ${t.bot ? `@${t.bot}` : ""}` : t?.enabled ? "Telegram · not paired" : "Off"} on={!!t?.paired} />
              <SystemRow label="MCP proxy · Agents SDK" value="Available" on />
            </ul>
          </Card>

          <Link to="/integrate" className="card group flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:border-saffron/40 sm:px-5">
            <span>
              <span className="block text-[13.5px] font-medium">Put Kavach in front of your agent</span>
              <span className="block text-[12.5px] text-muted">One line for the Agents SDK, MCP or Responses API</span>
            </span>
            <ArrowRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-saffron" />
          </Link>
        </div>
      </div>
    </div>
  );
}
