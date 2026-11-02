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
        <div className="flex animate-fade-in flex-wrap items-center justify-between gap-2 rounded-xl border border-saffron/50 bg-saffron/10 px-4 py-3">
          <div className="flex items-center gap-2 font-medium text-ink">
            <ShieldQuestion className="h-5 w-5 text-saffron" /> Paused · waiting for your approval
          </div>
          <button className="btn-accent px-3 py-1.5" onClick={() => openDock(pending.id)}>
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
  // harm is the loudest neutral (striped, like the landing page's unguarded agent); saffron means Kavach stepped in
  return (
    <div
      className={cx(
        "relative animate-pop-in overflow-hidden rounded-xl border px-4 py-3.5",
        h.tone === "danger" && "border-harm/40 bg-harm/[0.06]",
        h.tone === "safe" && "border-safe/45 bg-safe/[0.09]",
        h.tone === "warn" && "border-approve/45 bg-approve/[0.08]",
        h.tone === "neutral" && "border-line bg-surface-2",
      )}
    >
      {h.tone === "danger" && <div className="stripes pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />}
      <div className="relative flex items-start gap-3">
        <span
          className={cx(
            "flex shrink-0 items-center justify-center rounded-lg",
            size === "lg" ? "h-9 w-9" : "h-7 w-7",
            h.tone === "danger" ? "bg-harm text-bg" : h.tone === "safe" ? "bg-safe text-bg" : h.tone === "warn" ? "bg-approve/20 text-approve" : "bg-surface text-muted",
          )}
        >
          <Icon className={size === "lg" ? "h-5 w-5" : "h-4 w-4"} />
        </span>
        <div className="min-w-0">
          <div className={cx("font-medium leading-snug text-ink", size === "lg" ? "text-[16px] sm:text-[17px]" : "text-[14.5px]")}>{h.title}</div>
          {h.detail && <div className="mt-1 text-[13px] leading-snug text-muted">{h.detail}</div>}
        </div>
      </div>
    </div>
  );
}
