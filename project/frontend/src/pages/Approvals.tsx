import { Link } from "react-router-dom";
import { BellRing, Inbox } from "lucide-react";
import { api } from "../api";
import type { Approval } from "../types";
import { useApp, useKavachEvent, useResync } from "../store";
import { useAsync } from "../lib/hooks";
import { argsSummary, cx, dateTime } from "../lib/format";
import { ApprovalCard, actionTitle } from "../components/ApprovalCard";
import { EmptyState, ErrorNote, PageHeader, RiskMeter } from "../components/ui";

const STATUS_TONE: Record<Approval["status"], string> = {
  pending: "border-approve/40 bg-approve/10 text-approve",
  approved: "border-line bg-surface-2 text-ink",
  denied: "border-safe/40 bg-safe/10 text-safe",
  expired: "border-line bg-surface-2 text-muted",
};

export default function Approvals() {
  const { pending } = useApp();
  const all = useAsync(() => api.approvals(), []);
  useKavachEvent((e) => {
    if (e.type === "approval_requested" || e.type === "approval_resolved") void all.reload();
  });
  useResync(() => void all.reload());
  const history = (all.data ?? []).filter((a) => a.status !== "pending" || !pending.some((p) => p.id === a.id));

  return (
    <div>
      <PageHeader
        title="Approvals"
        subtitle="When an action is risky but might be legitimate, Kavach holds it and shows you a deterministic read-back built from the exact bytes the agent will send. Your approval is bound to that digest."
      />

      <section className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <BellRing className="h-4 w-4 text-saffron" /> Waiting for you
          <span className="chip border-approve/40 bg-approve/10 text-approve">{pending.length}</span>
        </h2>
        {pending.length ? (
          <div className="grid gap-5 xl:grid-cols-2">
            {pending.map((a) => (
              <div key={a.id} className="mx-auto w-full max-w-[720px] animate-pop-in">
                <ApprovalCard approval={a} />
              </div>
            ))}
          </div>
        ) : (
          <div className="card">
            <EmptyState
              icon={<Inbox className="h-7 w-7" />}
              title="Nothing waiting"
              body={
                <>
                  Approval requests appear here and pop up wherever you are in the dashboard. Try the demo in the{" "}
                  <Link to="/lab" className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                    Attack Lab
                  </Link>
                  .
                </>
              }
            />
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold">History</h2>
        {all.error && <ErrorNote error={all.error} onRetry={all.reload} />}
        <div className="card overflow-hidden">
          {history.length === 0 ? (
            <EmptyState title={all.loading ? "Loading…" : "No resolved approvals yet"} />
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="table-base min-w-[760px]">
                <thead>
                  <tr>
                    <th>Requested</th>
                    <th>Action</th>
                    <th>Risk</th>
                    <th>Status</th>
                    <th>Resolved</th>
                    <th>Run</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((a) => (
                    <tr key={a.id} className="hover:bg-surface-2/50">
                      <td className="whitespace-nowrap text-muted">{dateTime(a.created_at)}</td>
                      <td className="max-w-[380px]">
                        <div className="font-medium">Agent wanted to {actionTitle(a.action?.tool ?? "")}</div>
                        <div className="truncate font-mono text-xs text-muted">{argsSummary(a.action?.args, 90)}</div>
                      </td>
                      <td>
                        <RiskMeter risk={a.risk} />
                      </td>
                      <td>
                        <span className={cx("chip", STATUS_TONE[a.status])}>{a.status}</span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-muted">
                        {a.resolved_at ? dateTime(a.resolved_at) : "—"}
                        {a.resolved_by && <div>via {a.resolved_by}</div>}
                      </td>
                      <td>
                        <Link to={`/runs/${a.run_id}`} className="font-mono text-xs text-brand hover:underline">
                          {a.run_id}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
