import { useRef } from "react";
import { Gauge, Timer, Wrench, X } from "lucide-react";
import type { Decision } from "../types";
import { ms } from "../lib/format";
import { RiskMeter, VerdictBadge } from "./ui";
import { TOOL_ICON } from "./Timeline";
import { useDialogFocus } from "../lib/hooks";
import { DecisionBody } from "./DecisionBody";
import { DecisionFeedback } from "./DecisionFeedback";

export function DecisionDrawer({ decision, onClose, onOpenPage }: { decision: Decision | null; onClose: () => void; onOpenPage?: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useDialogFocus(panel, !!decision, onClose);

  if (!decision) return null;
  const d = decision;
  const Icon = TOOL_ICON[d.action?.tool] ?? Wrench;

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Decision details">
      <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <aside ref={panel} className="absolute inset-x-0 bottom-0 flex max-h-[92dvh] animate-sheet-up flex-col rounded-t-2xl border-t border-line bg-surface shadow-lift sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[560px] sm:animate-drawer-in sm:rounded-none sm:border-l sm:border-t-0">
        <header className="flex shrink-0 items-start gap-3 border-b border-line px-5 py-4">
          <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-surface-2 text-muted">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-semibold">{d.action?.tool}</span>
              <VerdictBadge verdict={d.verdict} size="md" />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span>step {d.step}</span>
              <span className="inline-flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5" /> risk <RiskMeter risk={d.risk} />
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer className="h-3.5 w-3.5" /> {ms(d.latency_ms)}
              </span>
            </div>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-ink" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-5">
          <DecisionBody decision={d} onOpenPage={onOpenPage} footer={<DecisionFeedback decisionId={d.id} />} />
        </div>
      </aside>
    </div>
  );
}
