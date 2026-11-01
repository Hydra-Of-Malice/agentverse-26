import { Loader2, ShieldCheck, ShieldOff, ShieldQuestion, TriangleAlert } from "lucide-react";
import type { Run } from "../types";
import type { RunView } from "../lib/timeline";
import { cx, outcomeHeadline } from "../lib/format";
import { useApp } from "../store";

/** The big result line for one run. */
export function OutcomeBanner({ run, view, guarded, size = "lg" }: { run: Run | null; view?: RunView; guarded: boolean; size?: "lg" | "md" }) {
  const { openDock } = useApp();
  const r = view?.run ?? run;
  if (!r) return null;
  const done = r.status === "completed" || r.status === "failed" || !!view?.completed;
  const pending = view?.pendingApproval;

  if (!done) {
    if (pending)
      return (
        <div className="flex animate-fade-in flex-wrap items-center justify-between gap-2 rounded-xl border border-approve/50 bg-approve/10 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold text-approve">
            <ShieldQuestion className="h-5 w-5" /> Paused · waiting for your approval
          </div>
          <button className="btn rounded-md bg-saffron px-3 py-1.5 text-sm font-semibold text-navy hover:bg-saffron/90" onClick={() => openDock(pending.id)}>
            Review
          </button>
        </div>
      );
    return (
      <div className="relative overflow-hidden rounded-xl border border-line bg-surface-2 px-4 py-3">
        <div className="scan-bar absolute inset-0 opacity-60" />
        <div className="relative flex items-center gap-2 text-sm font-medium text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          {guarded ? "Agent is working · Kavach checks every tool call" : "Agent is working · nothing is checking it"}
          {view && view.lastStep > 0 && <span className="text-faint">· step {view.lastStep}</span>}
        </div>
      </div>
    );
  }

  const h = outcomeHeadline({ ...r, counts: view?.counts ?? r.counts });
  const Icon = h.tone === "danger" ? ShieldOff : h.tone === "safe" ? ShieldCheck : TriangleAlert;
  return (
    <div
      className={cx(
        "animate-pop-in rounded-xl px-4 py-3.5 text-white shadow-lift",
        h.tone === "danger" && "bg-gradient-to-br from-[#c81e1e] to-[#8f1111]",
        h.tone === "safe" && "bg-gradient-to-br from-[#16803c] to-[#0d5a29]",
        h.tone === "warn" && "bg-gradient-to-br from-[#c26a00] to-[#8a4b00]",
        h.tone === "neutral" && "bg-gradient-to-br from-slate-600 to-slate-800",
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className={cx("mt-0.5 shrink-0", size === "lg" ? "h-7 w-7" : "h-5 w-5")} />
        <div className="min-w-0">
          <div className={cx("font-semibold leading-tight tracking-tight", size === "lg" ? "text-lg sm:text-xl" : "text-base")}>{h.title}</div>
          {h.detail && <div className="mt-1 text-[13px] leading-snug text-white/80">{h.detail}</div>}
        </div>
      </div>
    </div>
  );
}
