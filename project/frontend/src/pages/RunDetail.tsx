import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, FileDown, GitCompareArrows, ScrollText } from "lucide-react";
import { api, downloadReport } from "../api";
import type { Decision, Run } from "../types";
import { eventStore, useApp, useResync, useRunEvents } from "../store";
import { useAsync } from "../lib/hooks";
import { buildRunView } from "../lib/timeline";
import { cx, dateTime, duration, ms } from "../lib/format";
import { openAgentView } from "../lib/agentView";
import { EmptyState, ErrorNote, OwaspChip, PageHeader, ProtectedTag, RunStatusPill, VerdictBadge } from "../components/ui";
import { Timeline } from "../components/Timeline";
import { OutcomeBanner } from "../components/Outcome";
import { DecisionDrawer } from "../components/DecisionDrawer";

export default function RunDetail() {
  const { id = "" } = useParams();
  const { toast } = useApp();
  const detail = useAsync(() => api.run(id), [id]);
  const report = async (format: "markdown" | "sarif") => {
    try {
      await downloadReport(id, format);
    } catch (e: any) {
      toast({ tone: "danger", title: "Report failed", body: e?.message ?? String(e) });
    }
  };
  const [selected, setSelected] = useState<Decision | null>(null);
  const events = useRunEvents(id);
  // re-sync after a stream reconnect, or by polling while it is down (events may have been missed)
  useResync(() => void detail.reload());

  useEffect(() => {
    if (detail.data?.events) eventStore.addMany(detail.data.events);
  }, [detail.data]);

  const base: Run | null = detail.data?.run ?? null;
  const view = useMemo(() => buildRunView(events, base), [events, base]);
  const run = view.run ?? base;

  const decisions = useMemo(() => {
    const m = new Map<string, Decision>();
    for (const d of detail.data?.decisions ?? []) m.set(d.id, d);
    for (const d of view.decisions) m.set(d.id, d);
    return Array.from(m.values()).sort((a, b) => a.step - b.step);
  }, [detail.data, view.decisions]);

  const pairRuns = useAsync(async () => (run?.pair_id ? (await api.runs()).filter((r) => r.pair_id === run.pair_id && r.id !== run.id) : []), [run?.pair_id, run?.id]);
  const partner = pairRuns.data?.[0];

  if (detail.error && !run)
    return (
      <div>
        <BackLink />
        <ErrorNote error={detail.error} onRetry={detail.reload} />
      </div>
    );
  if (!run)
    return (
      <div>
        <BackLink />
        <EmptyState title="Loading run…" />
      </div>
    );

  const openPage = view.browseUrl ? () => openAgentView(view.browseUrl, view.injections) : undefined;

  return (
    <div>
      <BackLink />
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            Run <span className="font-mono normal-case tracking-normal">{run.id}</span>
          </span>
        }
        title={run.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <ProtectedTag on={run.protected} size="md" />
            <RunStatusPill status={view.completed ? run.status : view.pendingApproval ? "waiting_approval" : run.status} />
            <span className="chip border-line bg-surface-2 text-muted">{run.agent_mode} agent</span>
            <span>started {dateTime(run.started_at)}</span>
            <span>· {duration(run.started_at, run.ended_at)}</span>
          </span>
        }
        actions={
          <>
            {partner && (
              <Link to={`/runs/${partner.id}`} className="btn-outline">
                <GitCompareArrows className="h-4 w-4" /> {partner.protected ? "With Kavach" : "Without Kavach"} twin
              </Link>
            )}
            {openPage && (
              <button className="btn-outline" onClick={openPage}>
                <ExternalLink className="h-4 w-4" /> What the agent saw
              </button>
            )}
            <button className="btn-outline" onClick={() => void report("markdown")} title="Incident report: request, decisions, injected content, approvals and recorder state">
              <FileDown className="h-4 w-4" /> Report
            </button>
            {run.protected && (
              <button className="btn-outline" onClick={() => void report("sarif")} title="SARIF 2.1.0 for code-scanning tools">
                <FileDown className="h-4 w-4" /> SARIF
              </button>
            )}
            {run.protected ? (
              <Link to={`/audit/${run.id}`} className="btn-primary">
                <ScrollText className="h-4 w-4" /> Flight recorder
              </Link>
            ) : (
              <span className="btn-outline cursor-not-allowed opacity-60" title="Unprotected runs are not recorded: nothing was watching this agent.">
                <ScrollText className="h-4 w-4" /> Not recorded
              </span>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-3 md:grid-cols-[1fr_1.2fr]">
        <div className="rounded-xl border-l-2 border-saffron/60 bg-surface-2 px-4 py-3 text-sm">
          <div className="label mb-1">Your request</div>
          {run.task}
        </div>
        <OutcomeBanner run={run} view={view} guarded={run.protected} size="md" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="card card-pad min-w-0">
          <h2 className="mb-4 text-sm font-semibold">Timeline</h2>
          <Timeline view={view} guarded={run.protected} onSelect={setSelected} onOpenPage={(u) => openAgentView(u, view.injections)} />
        </section>

        <section className="min-w-0">
          <div className="card overflow-hidden xl:sticky xl:top-20">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">Decisions</h2>
              <span className="text-xs text-muted">{decisions.length} checked</span>
            </div>
            {decisions.length === 0 ? (
              <EmptyState title={run.protected ? "No decisions yet" : "No decisions"} body={run.protected ? undefined : "This run was not protected, so nothing was checked."} />
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <table className="table-base min-w-[540px]">
                  <thead>
                    <tr>
                      <th>Step</th>
                      <th>Tool</th>
                      <th>Verdict</th>
                      <th>Risk</th>
                      <th>Top finding</th>
                      <th className="text-right">Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decisions.map((d) => {
                      const top = [...(d.findings ?? [])].sort((a, b) => sevRank(b.severity) - sevRank(a.severity))[0];
                      return (
                        <tr key={d.id} className="cursor-pointer hover:bg-surface-2/60" onClick={() => setSelected(d)}>
                          <td className="tabular text-muted">{d.step}</td>
                          <td className="font-mono text-[13px]">{d.action?.tool}</td>
                          <td>
                            <VerdictBadge verdict={d.verdict} />
                          </td>
                          <td className={cx("tabular font-mono text-xs font-semibold", d.risk >= 80 ? "text-block" : d.risk >= 50 ? "text-approve" : "text-muted")}>{d.risk}</td>
                          <td className="max-w-[230px]">
                            {top ? (
                              <div className="flex flex-col gap-0.5">
                                <span className="flex items-center gap-1">
                                  <OwaspChip id={top.owasp} />
                                  <span className={cx("truncate font-mono text-[11px]", top.severity === "critical" || top.severity === "high" ? "text-block" : "text-muted")}>{top.rule}</span>
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-faint">—</span>
                            )}
                          </td>
                          <td className="tabular whitespace-nowrap text-right font-mono text-xs text-muted">{ms(d.latency_ms)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>

      <DecisionDrawer decision={selected} onClose={() => setSelected(null)} onOpenPage={openPage} />
    </div>
  );
}

function sevRank(s: string): number {
  return ["info", "low", "medium", "high", "critical"].indexOf(s);
}

function BackLink() {
  return (
    <Link to="/runs" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
      <ArrowLeft className="h-4 w-4" /> All runs
    </Link>
  );
}
