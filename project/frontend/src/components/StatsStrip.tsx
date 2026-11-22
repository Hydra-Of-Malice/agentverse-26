import { useEffect, useRef } from "react";
import { Ban, Fish, IndianRupee, ListTree, ShieldCheck, ThumbsUp } from "lucide-react";
import { api } from "../api";
import { useAsync } from "../lib/hooks";
import { inr, num, cx } from "../lib/format";
import { useKavachEvent, useResync } from "../store";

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
  useResync(() => void s.reload());
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const d = s.data;
  const items = [
    { label: "Leaks prevented", value: d ? num(d.leaks_prevented) : "–", icon: ShieldCheck, tone: "text-saffron" },
    { label: "Money saved", value: d ? inr(d.money_saved_inr) : "–", icon: IndianRupee, tone: "text-faint" },
    { label: "Actions blocked", value: d ? num(d.blocked) : "–", icon: Ban, tone: "text-saffron" },
    { label: "Runs", value: d ? num(d.runs) : "–", icon: ListTree, tone: "text-faint" },
    { label: "Decoys tripped", value: d ? num(d.canaries_tripped ?? 0) : "–", icon: Fish, tone: "text-saffron" },
    {
      label: "Right call? (yes / no)",
      value: d ? `${num(d.feedback?.agree ?? 0)} / ${num(d.feedback?.disagree ?? 0)}` : "–",
      icon: ThumbsUp,
      tone: "text-faint",
    },
  ];
  return (
    <div className={cx("card grid grid-cols-2 overflow-hidden md:grid-cols-3 xl:grid-cols-6", className)}>
      {items.map((it, i) => (
        <div key={it.label} className={cx("px-4 py-3.5 sm:px-5", i % 2 === 1 && "border-l border-line", i >= 2 && "border-t border-line", "md:border-t-0", i % 3 !== 0 && "md:border-l", i >= 3 && "md:border-t xl:border-t-0", i === 3 && "md:border-l-0 xl:border-l")}>
          <div className="flex items-center gap-1.5 text-[12.5px] text-muted">
            <it.icon className={cx("h-3.5 w-3.5 shrink-0", it.tone)} />
            {it.label}
          </div>
          <div className="mt-1.5 truncate font-display text-[22px] leading-tight tracking-[-0.01em] sm:text-[24px]" key={String(it.value)}>
            <span className="inline-block animate-count-up">{it.value}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
