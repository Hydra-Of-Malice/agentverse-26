import { useEffect, useRef } from "react";
import { Ban, IndianRupee, ListTree, ShieldCheck } from "lucide-react";
import { api } from "../api";
import { useAsync } from "../lib/hooks";
import { inr, num, cx } from "../lib/format";
import { useKavachEvent } from "../store";

/** Overview numbers from GET /api/stats; refreshes when runs finish or actions are blocked. */
export function StatsStrip({ className }: { className?: string }) {
  const s = useAsync(() => api.stats(), []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useKavachEvent((e) => {
    if (e.type === "run_completed" || e.type === "approval_resolved" || (e.type === "decision" && e.data?.decision?.verdict === "block")) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void s.reload(), 400);
    }
  });
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const d = s.data;
  const items = [
    { label: "Leaks prevented", value: d ? num(d.leaks_prevented) : "–", icon: ShieldCheck, tone: "text-allow" },
    { label: "Money saved", value: d ? inr(d.money_saved_inr) : "–", icon: IndianRupee, tone: "text-ink" },
    { label: "Actions blocked", value: d ? num(d.blocked) : "–", icon: Ban, tone: "text-block" },
    { label: "Runs", value: d ? num(d.runs) : "–", icon: ListTree, tone: "text-ink" },
  ];
  return (
    <div className={cx("grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface shadow-card md:grid-cols-4", className)}>
      {items.map((it, i) => (
        <div key={it.label} className={cx("flex items-center gap-3 px-4 py-3", i % 2 === 1 && "border-l border-line", i >= 2 && "border-t border-line md:border-t-0", i === 2 && "md:border-l")}>
          <it.icon className={cx("h-5 w-5 shrink-0", it.tone)} />
          <div className="min-w-0">
            <div className={cx("tabular truncate text-lg font-semibold leading-tight sm:text-xl", it.tone)} key={String(it.value)}>
              <span className="inline-block animate-fade-in">{it.value}</span>
            </div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-faint">{it.label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
