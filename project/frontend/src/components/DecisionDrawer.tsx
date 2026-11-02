import { useEffect, type ReactNode } from "react";
import { ExternalLink, Gauge, Timer, Wrench, X } from "lucide-react";
import type { Decision } from "../types";
import { cx, ms } from "../lib/format";
import { ReadbackList } from "./Readback";
import { CopyButton, JsonBlock, OwaspChip, RiskMeter, SeverityChip, VerdictBadge } from "./ui";
import { TOOL_ICON } from "./Timeline";

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="label">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function DecisionDrawer({ decision, onClose, onOpenPage }: { decision: Decision | null; onClose: () => void; onOpenPage?: () => void }) {
  useEffect(() => {
    if (!decision) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decision, onClose]);

  if (!decision) return null;
  const d = decision;
  const Icon = TOOL_ICON[d.action?.tool] ?? Wrench;
  const agreement = Math.round((d.consensus?.agreement ?? 0) * 100);

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Decision details">
      <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="absolute inset-x-0 bottom-0 flex max-h-[92dvh] animate-sheet-up flex-col rounded-t-2xl border-t border-line bg-surface shadow-lift sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[560px] sm:animate-drawer-in sm:rounded-none sm:border-l sm:border-t-0">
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

        <div className="scrollbar-thin flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <p className="text-[15px] leading-relaxed">{d.explanation}</p>

          <Section title={`Findings (${d.findings?.length ?? 0})`}>
            {d.findings?.length ? (
              <ul className="space-y-2">
                {d.findings.map((f, i) => (
                  <li key={i} className="rounded-lg border border-line px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SeverityChip severity={f.severity} />
                      <OwaspChip id={f.owasp} withName />
                    </div>
                    <div className="mt-1.5 font-mono text-[12px] text-muted">{f.rule}</div>
                    <div className="mt-0.5 text-sm">{f.message}</div>
                    {f.evidence && Object.keys(f.evidence).length > 0 && <JsonBlock value={f.evidence} className="mt-2" maxH="max-h-40" />}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm text-muted">No rule fired.</div>
            )}
          </Section>

          <Section title="Read-back (what a human would see)">
            <ReadbackList segments={d.readback} size="sm" />
          </Section>

          <Section title="Consensus" right={<span className="tabular text-xs text-muted">agreement {agreement}%</span>}>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className={cx("h-full rounded-full", agreement >= 75 ? "bg-ink/60" : "bg-approve")} style={{ width: `${agreement}%` }} />
            </div>
            <ul className="mt-3 space-y-2.5">
              {d.consensus?.judges?.map((j) => (
                <li key={j.name} className="rounded-lg border border-line px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-medium">{j.name}</span>
                    <VerdictBadge verdict={j.vote} />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="w-10 text-[11px] text-faint">trust</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-ink/60" style={{ width: `${Math.round(j.trust * 100)}%` }} />
                    </div>
                    <span className="tabular w-9 text-right font-mono text-[11px] text-muted">{j.trust.toFixed(2)}</span>
                  </div>
                  <div className="mt-1.5 text-[13px] text-muted">{j.reason}</div>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Action">
            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-faint">digest</span>
                <code className="break-all font-mono text-[12px]">{d.action?.digest}</code>
                <CopyButton text={d.action?.digest ?? ""} />
              </div>
              {d.action?.destinations?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-faint">destinations</span>
                  {d.action.destinations.map((x) => (
                    <span key={x} className="chip border-line bg-surface-2 font-mono text-ink">
                      {x}
                    </span>
                  ))}
                </div>
              )}
              <JsonBlock value={d.action?.args ?? {}} />
            </div>
          </Section>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
            <span className="font-mono">{d.id}</span>
            {onOpenPage && (
              <button className="inline-flex items-center gap-1 font-medium text-brand hover:underline" onClick={onOpenPage}>
                <ExternalLink className="h-3.5 w-3.5" /> See what the agent saw
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
