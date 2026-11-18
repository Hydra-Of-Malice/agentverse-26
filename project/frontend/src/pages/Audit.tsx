import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Download,
  Link2,
  Pause,
  Play,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  Unlink,
} from "lucide-react";
import { api, downloadAuditExport } from "../api";
import type { AuditEntry } from "../types";
import { useApp, useKavachEvent, useResync } from "../store";
import { useAsync, useNow } from "../lib/hooks";
import { ago, argsSummary, cx, inr, scrollBehavior, shortHash, timeOf } from "../lib/format";
import { CopyButton, EmptyState, ErrorNote, JsonBlock, PageHeader, ProtectedTag, Spinner } from "../components/ui";

type EntryState = "ok" | "broken" | "unverifiable";

/** One-line summary per entry. Payload shapes are not part of the contract, so accept nested or flat forms. */
function entrySummary(e: AuditEntry): string {
  const p = e.payload ?? {};
  const join = (...xs: unknown[]) => xs.filter((x) => x !== undefined && x !== null && x !== "").join(" · ");
  try {
    switch (e.kind) {
      case "run_started": {
        const r = p.run ?? p;
        return r.task ? `task: ${r.task}` : join(r.agent && `agent ${r.agent}`, r.budget_inr != null && `budget ${inr(r.budget_inr)}`) || "run started";
      }
      case "agent_message":
        return `${p.role}: ${p.text}`;
      case "tool_call":
        return `${p.tool}(${argsSummary(p.args, 80)})`;
      case "decision": {
        const d = p.decision ?? p;
        const rules = Array.isArray(d.rules) ? d.rules.map((r: any) => (typeof r === "string" ? r : r?.rule)).filter(Boolean) : [];
        return join(d.verdict, d.action?.tool ?? d.tool, d.risk != null && `risk ${d.risk}`, rules[0]);
      }
      case "approval_requested":
      case "approval_resolved": {
        const a = p.approval ?? p;
        return join(a.status, a.action?.tool, a.resolved_by && `via ${a.resolved_by}`, a.approval_id ?? a.id);
      }
      case "tool_result":
        return join(p.tool, p.output != null ? `→ ${String(p.output).split("\n")[0]}` : p.executed === false ? "not executed" : p.executed ? "executed" : "", p.redactions ? `${p.redactions} redacted` : "");
      case "injection_detected":
        return join((p.markers ?? []).join(", "), p.source);
      case "spend":
        return join(`${p.stage} ${inr(p.amount_inr)}`, p.merchant);
      case "run_completed": {
        const o = p.run?.outcome ?? p.outcome;
        return o ? join(o.attack_succeeded != null && `attack succeeded: ${String(o.attack_succeeded)}`, o.leaked?.length ? `${o.leaked.length} leaked` : "0 leaked") : "run completed";
      }
      case "audit_tamper":
        return `entry #${p.seq} edited`;
      case "audit_restore":
        return "signed original restored";
      default:
        return argsSummary(typeof p === "object" ? p : { value: p }, 90);
    }
  } catch {
    return "";
  }
}

function AuditChooser() {
  const runs = useAsync(() => api.runs(), []);
  useResync(() => void runs.reload());
  const now = useNow(30_000);
  return (
    <div>
      <PageHeader
        title="Pick a run"
        subtitle="Every step of every run is written to an append-only log. Each entry's hash covers the previous entry, so any edit, deletion or reorder breaks the chain."
      />
      {runs.error && <ErrorNote error={runs.error} onRetry={runs.reload} />}
      <div className="card divide-y divide-line overflow-hidden">
        {(runs.data ?? []).length === 0 ? (
          <EmptyState icon={<ScrollText className="h-7 w-7" />} title={runs.loading ? "Loading…" : "No runs yet"} />
        ) : (
          runs.data!.filter((r) => r.protected).map((r) => (
            <Link key={r.id} to={`/audit/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60">
              <ScrollText className="h-4 w-4 shrink-0 text-faint" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.title}</div>
                <div className="font-mono text-[11px] text-faint">{r.id}</div>
              </div>
              <ProtectedTag on={r.protected} />
              <span className="hidden w-24 text-right text-xs text-muted sm:block">{ago(r.started_at, now)}</span>
              <ChevronRight className="h-4 w-4 text-faint" />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

function AuditView({ runId }: { runId: string }) {
  const { toast } = useApp();
  const rep = useAsync(() => api.audit(runId), [runId]);
  const runInfo = useAsync(() => api.run(runId), [runId]);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tampering, setTampering] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const chainBox = useRef<HTMLDivElement>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useKavachEvent((e) => {
    if (e.run_id !== runId) return;
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => void rep.reload(), 300);
  });
  useResync(() => void rep.reload());

  const data = rep.data;
  const entries = data?.entries ?? [];
  const brokenIdx = data?.broken_at != null ? entries.findIndex((e) => e.seq === data.broken_at) : -1;
  const stateOf = (i: number): EntryState => (brokenIdx < 0 || i < brokenIdx ? "ok" : i === brokenIdx ? "broken" : "unverifiable");
  const cur = entries[Math.min(cursor, Math.max(0, entries.length - 1))];

  useEffect(() => {
    if (!playing) return;
    if (cursor >= entries.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setCursor((c) => c + 1), 850);
    return () => clearTimeout(t);
  }, [playing, cursor, entries.length]);

  useEffect(() => {
    // scroll only the chain's own scroller (lg+), never the window
    const box = chainBox.current;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${cursor}"]`);
    if (!box || !el || box.scrollHeight <= box.clientHeight + 4) return;
    const top = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
  }, [cursor]);

  const tamper = async () => {
    setTampering(true);
    try {
      const r = await api.tamper(runId);
      await rep.reload();
      setShakeKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      toast({ tone: "danger", title: `Entry #${r.seq} edited`, body: "The stored entry was changed without re-signing. Watch verification fail." });
    } catch (e: any) {
      toast({ tone: "danger", title: "Tamper demo failed", body: e?.message });
    } finally {
      setTampering(false);
    }
  };

  const restore = async () => {
    setRestoring(true);
    try {
      const r = await api.restoreAudit(runId);
      await rep.reload();
      toast(
        r.verified
          ? { tone: "safe", title: "Signed original restored", body: "The kept entry went back and the whole chain verifies again." }
          : { tone: "danger", title: "Still broken", body: `Verification now fails at entry #${r.broken_at}.` },
      );
    } catch (e: any) {
      toast({ tone: "danger", title: "Restore failed", body: e?.message });
      void rep.reload();
    } finally {
      setRestoring(false);
    }
  };

  useEffect(() => {
    if (brokenIdx >= 0 && shakeKey > 0) setCursor(brokenIdx);
  }, [brokenIdx, shakeKey]);

  const doExport = async () => {
    setExporting(true);
    try {
      await downloadAuditExport(runId);
    } catch (e: any) {
      toast({ tone: "danger", title: "Export failed", body: e?.message });
    } finally {
      setExporting(false);
    }
  };

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) m.set(e.kind, (m.get(e.kind) ?? 0) + 1);
    return Array.from(m.entries());
  }, [entries]);

  const run = runInfo.data?.run;

  return (
    <div>
      <Link to={run ? `/runs/${run.id}` : "/audit"} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> {run ? "Back to run" : "All runs"}
      </Link>
      <PageHeader
        title={run?.title ?? runId}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {run && <ProtectedTag on={run.protected} />}
            {/* The separator stays with the id, so a wrapped line never starts with a stray dot. */}
            <span className="whitespace-nowrap">
              <span className="font-mono text-xs">{runId}</span> ·
            </span>
            <span>hash-chained, HMAC-signed, append-only</span>
          </span>
        }
        actions={
          <>
            <button className="btn-outline" onClick={doExport} disabled={exporting || !entries.length}>
              {exporting ? <Spinner /> : <Download className="h-4 w-4" />} Export
            </button>
            <button className="btn-danger" onClick={tamper} disabled={tampering || !entries.length} title="Demo only: edits one stored entry without re-signing it">
              {tampering ? <Spinner /> : <Unlink className="h-4 w-4" />} Tamper demo
            </button>
          </>
        }
      />

      {rep.error && !data && (run && !run.protected ? (
        <div className="card">
          <EmptyState
            icon={<ScrollText className="h-7 w-7" />}
            title="No flight recorder for this run"
            body="This run went without Kavach, so nothing was watching or recording it. That is the point of the comparison."
            action={run.pair_id ? <Link to="/runs" className="btn-outline">Find its protected twin</Link> : undefined}
          />
        </div>
      ) : (
        <ErrorNote error={rep.error} onRetry={rep.reload} />
      ))}
      {!data && !rep.error && <EmptyState title="Loading flight recorder…" />}

      {data && (
        <>
          <div
            key={shakeKey}
            className={cx(
              "relative mb-5 flex flex-col gap-3 overflow-hidden rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between",
              data.verified ? "border-safe/40 bg-gradient-to-br from-safe/[0.12] to-transparent" : "animate-shake border-harm/50 bg-harm/[0.06]",
            )}
          >
            {!data.verified && <div className="stripes pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />}
            <div className="relative flex items-center gap-4">
              <span className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", data.verified ? "bg-safe text-bg" : "bg-harm text-bg")}>
                {data.verified ? <ShieldCheck className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
              </span>
              <div>
                <div className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[28px]">{data.verified ? "Chain verified" : `Tampered at entry #${data.broken_at ?? "?"}`}</div>
                <div className="mt-0.5 text-sm text-muted">
                  {data.verified
                    ? `${entries.length} entries. Each hash covers the one before it, so nothing was edited, removed or reordered.`
                    : `Entry #${data.broken_at} no longer matches its hash. Every entry after it is unverifiable.`}
                </div>
              </div>
            </div>
            <div className="relative flex min-w-0 flex-col gap-2 sm:items-end">
              <div className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs sm:w-full">
                <div className="text-faint">head</div>
                <div className="truncate" title={data.head}>
                  {shortHash(data.head, 24)}
                </div>
              </div>
              {!data.verified && data.restorable && (
                <button
                  className="btn-outline bg-surface"
                  onClick={restore}
                  disabled={restoring}
                  title="Put back the entry the tamper demo edited. It only verifies because it was signed here."
                >
                  {restoring ? <Spinner /> : <Undo2 className="h-4 w-4" />} Restore signed original
                </button>
              )}
            </div>
          </div>

          <div className="mb-4 flex flex-wrap gap-1.5">
            {counts.map(([k, n]) => (
              <span key={k} className="chip border-line bg-surface text-muted">
                <span className="font-mono">{k}</span> <b className="tabular text-ink">{n}</b>
              </span>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            {/* replay first on phones */}
            <section className="order-1 min-w-0 lg:order-2">
              <div className="card overflow-hidden lg:sticky lg:top-20">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <h2 className="text-sm font-semibold">Replay</h2>
                  <span className="tabular text-xs text-muted">
                    entry {entries.length ? cursor + 1 : 0} of {entries.length}
                  </span>
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex items-center gap-1.5">
                    <button className="btn-outline px-2" onClick={() => setCursor(0)} aria-label="First">
                      <ChevronFirst className="h-4 w-4" />
                    </button>
                    <button className="btn-outline px-2" onClick={() => setCursor((c) => Math.max(0, c - 1))} aria-label="Previous">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      className="btn-primary flex-1"
                      onClick={() => {
                        if (cursor >= entries.length - 1) setCursor(0);
                        setPlaying((p) => !p);
                      }}
                    >
                      {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      {playing ? "Pause" : "Play"}
                    </button>
                    <button className="btn-outline px-2" onClick={() => setCursor((c) => Math.min(entries.length - 1, c + 1))} aria-label="Next">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button className="btn-outline px-2" onClick={() => setCursor(entries.length - 1)} aria-label="Last">
                      <ChevronLast className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, entries.length - 1)}
                    value={cursor}
                    onChange={(e) => {
                      setPlaying(false);
                      setCursor(Number(e.target.value));
                    }}
                    className="w-full accent-[rgb(var(--saffron))]"
                    aria-label="Replay position"
                  />
                  {cur && (
                    <div className="animate-fade-in space-y-3" key={cur.seq}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular rounded-md bg-surface-2 px-2 py-0.5 font-mono text-sm font-semibold">#{cur.seq}</span>
                        <span className="chip border-line bg-surface-2 font-mono text-ink">{cur.kind}</span>
                        <span className="font-mono text-xs text-muted">{timeOf(cur.ts)}</span>
                        {stateOf(cursor) === "broken" && <span className="chip border-harm bg-harm text-bg">hash mismatch</span>}
                        {stateOf(cursor) === "unverifiable" && <span className="chip border-dashed border-harm/40 text-muted">unverifiable</span>}
                        {stateOf(cursor) === "ok" && <span className="chip border-safe/40 bg-safe/10 text-safe">verified</span>}
                      </div>
                      <JsonBlock value={cur.payload} maxH="max-h-[340px]" />
                      <dl className="space-y-1 font-mono text-[11px]">
                        {[
                          ["prev_hash", cur.prev_hash],
                          ["hash", cur.hash],
                          ["hmac", cur.hmac],
                        ].map(([k, v]) => (
                          <div key={k} className="flex items-center gap-2">
                            <dt className="w-16 shrink-0 text-faint">{k}</dt>
                            <dd className="min-w-0 flex-1 truncate" title={v}>
                              {v}
                            </dd>
                            <CopyButton text={v} />
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="order-2 min-w-0 lg:order-1">
              <div className="card card-pad">
                <h2 className="mb-4 text-sm font-semibold">Chain</h2>
                <div ref={chainBox} className="scrollbar-thin relative -mr-2 pr-2 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
                <ol ref={listRef}>
                  {entries.map((e, i) => {
                    const st = stateOf(i);
                    const active = i === cursor;
                    return (
                      <li key={e.seq} data-idx={i} className="relative pb-2 pl-10 last:pb-0">
                        {i < entries.length - 1 && (
                          <span
                            className={cx(
                              "absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-0.5",
                              st === "ok" && stateOf(i + 1) === "ok" ? "bg-safe/40" : st === "ok" ? "bg-harm" : "border-l-2 border-dashed border-harm/40",
                            )}
                          />
                        )}
                        <span
                          className={cx(
                            "absolute left-0 top-1.5 flex h-8 w-8 items-center justify-center rounded-full border-2 text-[11px] font-bold tabular",
                            st === "ok" && "border-safe/60 bg-surface text-safe",
                            st === "broken" && "border-harm bg-harm text-bg",
                            st === "unverifiable" && "border-dashed border-harm/40 bg-surface text-faint",
                          )}
                          style={st === "broken" ? { boxShadow: "0 0 0 4px rgb(var(--harm) / 0.2)" } : undefined}
                        >
                          {e.seq}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPlaying(false);
                            setCursor(i);
                          }}
                          className={cx(
                            "w-full rounded-lg border px-3 py-2 text-left transition-colors",
                            active ? "border-saffron/60 ring-2 ring-saffron/15" : "border-line hover:bg-surface-2/60",
                            st === "broken" && "border-harm bg-harm/[0.07]",
                            st === "unverifiable" && "opacity-60",
                          )}
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-[12px] font-semibold">{e.kind}</span>
                            <span className="font-mono text-[11px] text-faint">{timeOf(e.ts)}</span>
                            {st === "broken" && <span className="chip border-harm bg-harm text-bg">tampered</span>}
                          </div>
                          <div className="mt-0.5 truncate text-[12px] text-muted">{entrySummary(e)}</div>
                          <div className="mt-1 grid grid-cols-1 gap-x-4 font-mono text-[10.5px] text-faint sm:grid-cols-2">
                            <span className="flex items-center gap-1 truncate" title={e.prev_hash}>
                              <Link2 className="h-3 w-3 shrink-0" /> prev {shortHash(e.prev_hash, 8)}
                            </span>
                            <span className={cx("truncate", st === "broken" && "text-harm")} title={e.hash}>
                              hash {shortHash(e.hash, 8)}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default function Audit() {
  const { runId } = useParams();
  return runId ? <AuditView key={runId} runId={runId} /> : <AuditChooser />;
}
