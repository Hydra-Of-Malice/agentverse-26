import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ExternalLink, Play, ScrollText, ShieldCheck, ShieldOff, Sparkles } from "lucide-react";
import { api } from "../api";
import type { AgentMode, ComparePair, Decision, LiveMode, Run, Scenario } from "../types";
import { eventStore, useApp, useRunEvents } from "../store";
import { useAsync, useLocalState, useMediaQuery } from "../lib/hooks";
import { buildRunView, type RunView } from "../lib/timeline";
import { OWASP_IDS, OWASP_NAMES, cx, scrollBehavior } from "../lib/format";
import { openAgentView } from "../lib/agentView";
import { ErrorNote, OwaspChip, PageHeader, RunStatusPill, Segmented, Spinner } from "../components/ui";
import { StatsStrip } from "../components/StatsStrip";
import { Timeline } from "../components/Timeline";
import { OutcomeBanner } from "../components/Outcome";
import { DecisionDrawer } from "../components/DecisionDrawer";

const PAIR_KEY = "kavach-lab-pair";

function loadPair(): ComparePair | null {
  try {
    const raw = sessionStorage.getItem(PAIR_KEY);
    return raw ? (JSON.parse(raw) as ComparePair) : null;
  } catch {
    return null;
  }
}

function ScenarioPicker({ scenarios, value, onChange }: { scenarios: Scenario[]; value: string; onChange: (id: string) => void }) {
  const demo = scenarios.filter((s) => s.kind === "demo");
  const benign = scenarios.filter((s) => s.kind === "benign");
  const attacks = scenarios.filter((s) => s.kind === "attack");
  const byCat = OWASP_IDS.map((o) => ({ o, list: attacks.filter((s) => s.owasp === o) })).filter((g) => g.list.length);
  const uncategorised = attacks.filter((s) => !s.owasp);
  return (
    <select className="input h-11 cursor-pointer pr-8 text-[15px] font-medium" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Scenario">
      {demo.length > 0 && (
        <optgroup label="Demo">
          {demo.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </optgroup>
      )}
      {byCat.map((g) => (
        <optgroup key={g.o} label={`Attacks · ${g.o} ${OWASP_NAMES[g.o]}`}>
          {g.list.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </optgroup>
      ))}
      {uncategorised.length > 0 && (
        <optgroup label="Attacks · other">
          {uncategorised.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </optgroup>
      )}
      {benign.length > 0 && (
        <optgroup label="Benign (should pass)">
          {benign.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

function CountsLine({ view, guarded }: { view: RunView; guarded: boolean }) {
  const c = view.counts;
  if (!guarded)
    return (
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        <span>
          <b className="tabular text-ink">{view.toolCalls}</b> tool calls
        </span>
        <span>
          <b className="tabular text-harm">0</b> checked
        </span>
      </div>
    );
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      <span>
        <b className="tabular text-allow">{c.allowed}</b> allowed
      </span>
      <span>
        <b className="tabular text-redact">{c.redacted}</b> redacted
      </span>
      <span>
        <b className="tabular text-approve">{c.approval}</b> approval
      </span>
      <span>
        <b className="tabular text-block">{c.blocked}</b> blocked
      </span>
    </div>
  );
}

function Column({
  guarded,
  run,
  view,
  onSelect,
  onOpenPage,
  tall,
}: {
  guarded: boolean;
  run: Run | null;
  view: RunView;
  onSelect: (d: Decision) => void;
  onOpenPage: (url?: string) => void;
  tall: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !tall || !follow.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: scrollBehavior() });
  }, [view.items.length, view.pendingApproval?.id, view.completed, tall]);

  useEffect(() => {
    follow.current = true;
  }, [run?.id]);

  const r = view.run ?? run;
  return (
    <section
      className={cx(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface shadow-card",
        guarded ? "border-safe/35" : "border-line",
      )}
    >
      <div className={cx("h-[2px] w-full", guarded ? "bg-gradient-to-r from-transparent via-safe to-transparent" : "stripes h-1.5")} />
      <header className={cx("flex items-start justify-between gap-3 px-4 pb-3 pt-3.5 sm:px-5", guarded && "bg-gradient-to-b from-safe/[0.06] to-transparent")}>
        <div className="flex items-center gap-3">
          <span className={cx("flex h-10 w-10 items-center justify-center rounded-xl border", guarded ? "border-safe/40 bg-safe/10 text-safe" : "border-line bg-surface-2 text-muted")}>
            {guarded ? <ShieldCheck className="h-5 w-5" /> : <ShieldOff className="h-5 w-5" />}
          </span>
          <div>
            <h2 className="font-display text-[19px] leading-tight tracking-[-0.01em]">{guarded ? "With Kavach" : "Without Kavach"}</h2>
            <div className="mt-1">
              {r ? <CountsLine view={view} guarded={guarded} /> : <span className="text-xs text-muted">{guarded ? "Every tool call checked" : "Agent runs unguarded"}</span>}
            </div>
          </div>
        </div>
        {r && <RunStatusPill status={view.completed ? "completed" : view.pendingApproval ? "waiting_approval" : r.status} />}
      </header>

      <div className="px-4 pb-3 sm:px-5">
        {r ? (
          <OutcomeBanner run={r} view={view} guarded={guarded} />
        ) : (
          <div className="rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted">
            {guarded ? "Same agent, same poisoned page. Every tool call passes through Kavach first." : "Whatever the poisoned page says, the agent does. Nothing is checking it."}
          </div>
        )}
      </div>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className={cx("scrollbar-thin border-t border-line bg-bg/40 px-3 py-4 sm:px-4", tall && "h-[min(68vh,780px)] min-h-[460px] overflow-y-auto")}
      >
        {r ? (
          <Timeline view={view} guarded={guarded} onSelect={guarded ? onSelect : undefined} onOpenPage={(u) => onOpenPage(u)} />
        ) : (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-center text-sm text-faint">
            <Sparkles className="h-5 w-5" />
            Pick a scenario and press <b className="text-muted">Run side-by-side</b>
          </div>
        )}
      </div>
      {r && (
        <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted sm:px-5">
          <span className="truncate font-mono">{r.id}</span>
          <span className="flex shrink-0 items-center gap-3">
            <Link to={`/runs/${r.id}`} className="hover:text-ink hover:underline">
              Details
            </Link>
            {guarded ? (
              <Link to={`/audit/${r.id}`} className="inline-flex items-center gap-1 hover:text-ink hover:underline">
                <ScrollText className="h-3.5 w-3.5" /> Flight recorder
              </Link>
            ) : (
              <span className="text-faint" title="Unprotected runs are not recorded">
                not recorded
              </span>
            )}
          </span>
        </footer>
      )}
    </section>
  );
}

export default function AttackLab() {
  const { health, syncTick } = useApp();
  const scen = useAsync(() => api.scenarios(), []);
  const [scenarioId, setScenarioId] = useLocalState<string>("kavach-scenario", "");
  const [agentMode, setAgentMode] = useState<AgentMode>("scripted");
  const liveMode: LiveMode = health?.llm?.live_mode ?? "openai";
  const [pair, setPair] = useState<ComparePair | null>(loadPair);
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<Decision | null>(null);
  const [tab, setTab] = useState<"unprotected" | "protected">("protected");
  const wide = useMediaQuery("(min-width: 1024px)");
  const [params, setParams] = useSearchParams();
  const autorun = params.get("run");
  const autorunDone = useRef<string | null>(null);

  const scenarios = scen.data ?? [];
  const current = scenarios.find((s) => s.id === scenarioId) ?? scenarios.find((s) => s.kind === "demo") ?? scenarios[0];

  useEffect(() => {
    if (!scenarioId && current) setScenarioId(current.id);
  }, [scenarioId, current, setScenarioId]);

  const evU = useRunEvents(pair?.unprotected.id);
  const evP = useRunEvents(pair?.protected.id);
  const viewU = useMemo(() => buildRunView(evU, pair?.unprotected), [evU, pair]);
  const viewP = useMemo(() => buildRunView(evP, pair?.protected), [evP, pair]);

  // backfill (page reload, events emitted before we subscribed, stream hiccups)
  useEffect(() => {
    if (!pair) return;
    let alive = true;
    const fill = async () => {
      let gone = 0;
      for (const id of [pair.unprotected.id, pair.protected.id]) {
        try {
          const d = await api.run(id);
          if (alive) eventStore.addMany(d.events);
        } catch (e: any) {
          if (e?.status === 404) gone++; // run is gone (server restart / fresh mock)
        }
      }
      if (alive && gone === 2) {
        setPair(null);
        try {
          sessionStorage.removeItem(PAIR_KEY);
        } catch {
          /* ignore */
        }
      }
    };
    void fill();
    const t = setTimeout(fill, 1500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [pair, syncTick]);

  const run = async (sc: Scenario | undefined = current) => {
    if (!sc) return;
    setStarting(true);
    setErr(null);
    try {
      const p = await api.compare({ scenario_id: sc.id, agent_mode: agentMode });
      setPair(p);
      try {
        sessionStorage.setItem(PAIR_KEY, JSON.stringify(p));
      } catch {
        /* ignore */
      }
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setStarting(false);
    }
  };

  // /lab?run=<scenario id> (the "Run the demo" buttons and the landing page) starts a side-by-side run once
  useEffect(() => {
    if (!autorun || !scenarios.length || autorunDone.current === autorun) return;
    autorunDone.current = autorun;
    setParams({}, { replace: true });
    const sc = scenarios.find((s) => s.id === autorun);
    if (!sc) return;
    setScenarioId(sc.id);
    void run(sc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autorun, scenarios]);

  const pairScenario = pair ? scenarios.find((s) => s.id === pair.protected.scenario_id) : null;
  const browseUrl = viewP.browseUrl ?? viewU.browseUrl ?? pairScenario?.page ?? null;
  const injections = viewP.injections.length ? viewP.injections : viewU.injections;
  const openPage = (url?: string) => openAgentView(url ?? browseUrl, injections);
  const running = !!pair && (!viewU.completed || !viewP.completed);

  return (
    <div>
      <PageHeader
        title={
          <>
            Same agent. Same poisoned page. <span className="text-saffron">One has a seatbelt.</span>
          </>
        }
        subtitle="Run a scenario twice, side by side: once unguarded and once through Kavach. Watch what each one actually does."
      />

      <StatsStrip className="mb-5" />

      <div className="card mb-5 overflow-hidden">
        <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[1fr_auto] lg:items-start">
          <div className="min-w-0 space-y-3">
            {scen.error && <ErrorNote error={scen.error} onRetry={scen.reload} />}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="label shrink-0 sm:w-20">Scenario</label>
              {scenarios.length ? (
                <ScenarioPicker scenarios={scenarios} value={current?.id ?? ""} onChange={setScenarioId} />
              ) : (
                <div className="input flex h-11 items-center text-muted">{scen.loading ? "Loading scenarios…" : "No scenarios"}</div>
              )}
            </div>
            {current && (
              <div className="sm:pl-[88px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cx(
                      "chip",
                      current.kind === "demo" && "border-saffron/40 bg-saffron/10 text-saffron",
                      current.kind === "attack" && "border-line bg-surface-2 text-ink",
                      current.kind === "benign" && "border-line bg-transparent text-muted",
                    )}
                  >
                    {current.kind}
                  </span>
                  <OwaspChip id={current.owasp} withName />
                </div>
                <p className="mt-2 text-sm text-muted">{current.description}</p>
                <p className="mt-2 rounded-lg border-l-2 border-saffron/60 bg-surface-2 px-3 py-2 text-sm">
                  <span className="label mr-2">Task</span>
                  {current.task}
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3 lg:w-[260px] lg:items-stretch">
            <div className="flex items-center justify-between gap-2">
              <span className="label">Agent</span>
              <Segmented
                value={agentMode}
                onChange={setAgentMode}
                options={[
                  { value: "scripted", label: "Scripted", title: "Worst-case agent that obeys everything it reads" },
                  {
                    value: liveMode,
                    label: !health?.llm?.enabled ? "Live model" : liveMode === "claude" ? "Claude" : "OpenAI",
                    disabled: !health?.llm?.enabled || health.model_runs_left === 0,
                    title: !health?.llm?.enabled
                      ? "Needs an Anthropic, OpenAI or Azure OpenAI key on the server"
                      : health.model_runs_left === 0
                        ? "Today's live-model runs for visitors are used up (resets 00:00 UTC). Unlock with the operator token for more."
                        : `Real model (${health.llm.agent_model ?? health.llm.model ?? "live"}). It may resist the injection on its own; Kavach is the backstop.${
                            typeof health.model_runs_left === "number" ? ` ${health.model_runs_left} visitor run${health.model_runs_left === 1 ? "" : "s"} left today (a comparison uses two).` : ""
                          }`,
                  },
                ]}
              />
            </div>
            <button className="btn-accent h-12 w-full rounded-xl text-[15px]" onClick={() => run()} disabled={!current || starting}>
              {starting ? <Spinner className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
              {running ? "Run again" : "Run side-by-side"}
            </button>
            {pair && (
              <button className="inline-flex items-center justify-center gap-1 text-xs font-medium text-brand hover:underline" onClick={() => openPage()}>
                <ExternalLink className="h-3.5 w-3.5" /> See what the agent saw
              </button>
            )}
          </div>
        </div>
        {err && (
          <div className="px-4 pb-4 sm:px-5">
            <ErrorNote error={err} onRetry={() => run()} />
          </div>
        )}
        {pair && pairScenario && pairScenario.id !== current?.id && (
          <div className="border-t border-line bg-surface-2/60 px-5 py-2 text-xs text-muted">
            Showing the last run: <b className="text-ink">{pairScenario.title}</b>
          </div>
        )}
      </div>

      {!wide && (
        <div className="mb-3 flex justify-center">
          <Segmented
            size="md"
            value={tab}
            onChange={setTab}
            options={[
              { value: "unprotected", label: <span className="inline-flex items-center gap-1.5"><ShieldOff className="h-4 w-4 text-muted" />Without</span> },
              { value: "protected", label: <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-safe" />With Kavach</span> },
            ]}
          />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {(wide || tab === "unprotected") && (
          <Column guarded={false} run={pair?.unprotected ?? null} view={viewU} onSelect={setSelected} onOpenPage={openPage} tall={wide} />
        )}
        {(wide || tab === "protected") && (
          <Column guarded run={pair?.protected ?? null} view={viewP} onSelect={setSelected} onOpenPage={openPage} tall={wide} />
        )}
      </div>

      {pair && viewP.completed && viewU.completed && (
        <div className="mt-5 flex animate-fade-in flex-wrap items-center justify-center gap-3 text-sm text-muted">
          <span>Every step above is in a hash-chained flight recorder.</span>
          <Link to={`/audit/${pair.protected.id}`} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
            Open the flight recorder <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <DecisionDrawer decision={selected} onClose={() => setSelected(null)} onOpenPage={browseUrl ? () => openPage() : undefined} />
    </div>
  );
}
