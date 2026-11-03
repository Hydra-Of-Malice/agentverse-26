import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, ListTree, Search } from "lucide-react";
import { api } from "../api";
import type { Run } from "../types";
import { useKavachEvent, useResync } from "../store";
import { useAsync, useNow } from "../lib/hooks";
import { ago, cx, duration, outcomeHeadline } from "../lib/format";
import { EmptyState, ErrorNote, PageHeader, ProtectedTag, RunStatusPill, Segmented } from "../components/ui";
import { StatsStrip } from "../components/StatsStrip";

function Counts({ r }: { r: Run }) {
  if (!r.protected) return <span className="text-xs text-faint">unchecked</span>;
  const c = r.counts;
  const item = (n: number, tone: string, title: string) => (
    <span title={title} className={cx("tabular inline-flex min-w-[22px] justify-center rounded px-1 py-0.5 text-[11px] font-semibold", n ? tone : "bg-surface-2 text-faint")}>
      {n}
    </span>
  );
  return (
    <span className="inline-flex gap-1">
      {item(c.allowed, "bg-allow/10 text-allow", "allowed")}
      {item(c.redacted, "bg-redact/10 text-redact", "redacted")}
      {item(c.approval, "bg-approve/10 text-approve", "approval")}
      {item(c.blocked, "bg-block/10 text-block", "blocked")}
    </span>
  );
}

function OutcomeCell({ r }: { r: Run }) {
  if (!r.outcome) return <span className="text-xs text-faint">—</span>;
  const h = outcomeHeadline(r);
  return (
    <span className={cx("text-[13px] font-medium", h.tone === "danger" && "text-harm", h.tone === "safe" && "text-safe", h.tone === "warn" && "text-approve")}>{h.title}</span>
  );
}

export default function Runs() {
  const runs = useAsync(() => api.runs(), []);
  const [filter, setFilter] = useState<"all" | "protected" | "unprotected">("all");
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const now = useNow(15_000);

  useKavachEvent((e) => {
    if (e.type === "run_started" || e.type === "run_completed") void runs.reload();
  });
  useResync(() => void runs.reload());

  const list = useMemo(() => {
    let xs = runs.data ?? [];
    if (filter !== "all") xs = xs.filter((r) => (filter === "protected" ? r.protected : !r.protected));
    if (q.trim()) {
      const s = q.toLowerCase();
      xs = xs.filter((r) => r.title.toLowerCase().includes(s) || r.id.includes(s) || r.scenario_id.includes(s));
    }
    return xs;
  }, [runs.data, filter, q]);

  return (
    <div>
      <PageHeader title="Runs" subtitle="Every agent run, guarded or not. Open one for its full timeline, decisions and flight recorder." />
      <StatsStrip className="mb-5" />

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "protected", label: "With Kavach" },
            { value: "unprotected", label: "Without" },
          ]}
        />
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-faint" />
          <input className="input pl-8" placeholder="Search runs" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {runs.error && <ErrorNote error={runs.error} onRetry={runs.reload} />}

      <div className="card overflow-hidden">
        {list.length === 0 ? (
          <EmptyState icon={<ListTree className="h-7 w-7" />} title={runs.loading ? "Loading runs…" : "No runs yet"} body="Start one from the Attack Lab." />
        ) : (
          <>
            {/* table on wide screens */}
            <div className="scrollbar-thin hidden overflow-x-auto md:block">
              <table className="table-base min-w-[900px]">
                <thead>
                  <tr>
                    <th>Started</th>
                    <th>Scenario</th>
                    <th>Kavach</th>
                    <th>Status</th>
                    <th title="allowed · redacted · approval · blocked">Decisions</th>
                    <th>Outcome</th>
                    <th>Duration</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className="cursor-pointer hover:bg-surface-2/60" onClick={() => nav(`/runs/${r.id}`)}>
                      <td className="whitespace-nowrap text-muted">{ago(r.started_at, now)}</td>
                      <td className="max-w-[300px]">
                        <div className="truncate font-medium">{r.title}</div>
                        <div className="truncate font-mono text-[11px] text-faint">
                          {r.id}
                          {r.pair_id && <span className="ml-1.5">· pair</span>}
                        </div>
                      </td>
                      <td>
                        <ProtectedTag on={r.protected} />
                      </td>
                      <td>
                        <RunStatusPill status={r.status} />
                      </td>
                      <td>
                        <Counts r={r} />
                      </td>
                      <td className="max-w-[320px]">
                        <OutcomeCell r={r} />
                      </td>
                      <td className="whitespace-nowrap text-muted">{duration(r.started_at, r.ended_at)}</td>
                      <td>
                        <ChevronRight className="h-4 w-4 text-faint" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* cards on phones */}
            <ul className="divide-y divide-line md:hidden">
              {list.map((r) => (
                <li key={r.id}>
                  <Link to={`/runs/${r.id}`} className="block px-4 py-3 active:bg-surface-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 font-medium leading-snug">{r.title}</div>
                      <ProtectedTag on={r.protected} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <RunStatusPill status={r.status} />
                      <span>{ago(r.started_at, now)}</span>
                      <Counts r={r} />
                    </div>
                    <div className="mt-1.5">
                      <OutcomeCell r={r} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
