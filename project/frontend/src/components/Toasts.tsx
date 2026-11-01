import { AlertTriangle, CheckCircle2, Info, ShieldCheck, X } from "lucide-react";
import { useApp } from "../store";
import { cx } from "../lib/format";

const ICON = { safe: ShieldCheck, danger: AlertTriangle, warn: AlertTriangle, info: CheckCircle2 };
const TONE = {
  safe: "border-allow/40 text-allow",
  danger: "border-block/40 text-block",
  warn: "border-approve/40 text-approve",
  info: "border-brand/40 text-brand",
};

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 top-16 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:top-auto sm:bottom-24 sm:items-end">
      {toasts.map((t) => {
        const I = ICON[t.tone] ?? Info;
        return (
          <div key={t.id} className={cx("pointer-events-auto flex w-full max-w-sm animate-pop-in items-start gap-3 rounded-xl border bg-surface px-4 py-3 shadow-lift", TONE[t.tone])}>
            <I className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink">{t.title}</div>
              {t.body && <div className="mt-0.5 text-xs text-muted">{t.body}</div>}
            </div>
            <button className="text-faint hover:text-ink" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
