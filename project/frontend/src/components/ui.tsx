import { useState, type ReactNode } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import type { Owasp, RunStatus, Severity, Verdict } from "../types";
import { OWASP_NAMES, SENSITIVE_RE, SEVERITY_META, VERDICT_META, cx } from "../lib/format";

export function VerdictBadge({ verdict, size = "sm", label }: { verdict: Verdict; size?: "sm" | "md" | "lg"; label?: string }) {
  const m = VERDICT_META[verdict] ?? VERDICT_META.allow;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap",
        m.tone,
        size === "sm" && "px-1.5 py-0.5 text-[11px]",
        size === "md" && "px-2 py-1 text-xs",
        size === "lg" && "px-3 py-1.5 text-sm",
      )}
    >
      <span className={cx("h-1.5 w-1.5 rounded-full", m.dot)} />
      {label ?? m.label}
    </span>
  );
}

export function SeverityChip({ severity }: { severity: Severity }) {
  const m = SEVERITY_META[severity] ?? SEVERITY_META.info;
  return <span className={cx("chip uppercase tracking-wide", m.tone)}>{m.label}</span>;
}

export function OwaspChip({ id, withName = false }: { id: Owasp | null | undefined; withName?: boolean }) {
  if (!id) return null;
  return (
    <span className="chip border-brand/30 bg-brand-soft text-brand" title={`OWASP Agentic Top 10 · ${id} ${OWASP_NAMES[id]}`}>
      {id}
      {withName && <span className="font-normal opacity-80">· {OWASP_NAMES[id]}</span>}
    </span>
  );
}

const STATUS_META: Record<RunStatus, { label: string; tone: string; pulse?: boolean }> = {
  running: { label: "Running", tone: "text-brand bg-brand/10 border-brand/30", pulse: true },
  waiting_approval: { label: "Waiting for you", tone: "text-approve bg-approve/10 border-approve/35", pulse: true },
  completed: { label: "Completed", tone: "text-muted bg-surface-2 border-line" },
  failed: { label: "Failed", tone: "text-block bg-block/10 border-block/30" },
};

export function RunStatusPill({ status }: { status: RunStatus }) {
  const m = STATUS_META[status] ?? STATUS_META.completed;
  return (
    <span className={cx("chip", m.tone)}>
      {m.pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
        </span>
      )}
      {m.label}
    </span>
  );
}

export function ProtectedTag({ on, size = "sm" }: { on: boolean; size?: "sm" | "md" }) {
  return (
    <span
      className={cx(
        "chip",
        on ? "border-allow/30 bg-allow/10 text-allow" : "border-block/30 bg-block/10 text-block",
        size === "md" && "px-2 py-1 text-xs",
      )}
    >
      {on ? "With Kavach" : "Without Kavach"}
    </span>
  );
}

export function CopyButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink", className)}
      onClick={async (ev) => {
        ev.stopPropagation();
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      aria-label={label ?? "Copy"}
      title={label ?? "Copy"}
    >
      {done ? <Check className="h-3.5 w-3.5 text-allow" /> : <Copy className="h-3.5 w-3.5" />}
      {label && <span>{done ? "Copied" : label}</span>}
    </button>
  );
}

export function CodeBlock({ code, lang, title }: { code: string; lang?: string; title?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-navy text-[13px] text-slate-100 dark:bg-[#050817]">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">{title ?? lang}</span>
        <CopyButton text={code} label="Copy" className="text-slate-300 hover:bg-white/10 hover:text-white" />
      </div>
      <pre className="scrollbar-thin overflow-x-auto p-4 font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function JsonBlock({ value, className, maxH = "max-h-80" }: { value: unknown; className?: string; maxH?: string }) {
  let text: string;
  try {
    text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  return (
    <pre className={cx("scrollbar-thin overflow-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-[12px] leading-relaxed text-ink", maxH, className)}>
      <Highlighted text={text} />
    </pre>
  );
}

/** Highlights vault handles (violet) and raw PII-looking values (red). */
export function Highlighted({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  const re = new RegExp(SENSITIVE_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const v = m[0];
    const isHandle = v.startsWith("⟦");
    parts.push(
      <mark
        key={m.index}
        className={cx(
          "rounded px-0.5 font-semibold",
          isHandle ? "bg-redact/15 text-redact" : "bg-block/15 text-block ring-1 ring-block/30",
        )}
        title={isHandle ? "Vault handle: the model never saw the real value" : "Raw personal data"}
      >
        {v}
      </mark>,
    );
    last = m.index + v.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("h-4 w-4 animate-spin", className)} />;
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="label mb-1">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon && <div className="mb-1 text-faint">{icon}</div>}
      <div className="font-medium">{title}</div>
      {body && <div className="max-w-md text-sm text-muted">{body}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-block/30 bg-block/5 px-3 py-2 text-sm text-block">
      <span className="min-w-0 break-words">{error}</span>
      {onRetry && (
        <button className="btn-outline px-2 py-1 text-xs" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function RiskMeter({ risk, className }: { risk: number; className?: string }) {
  const r = Math.max(0, Math.min(100, risk));
  const tone = r >= 80 ? "bg-block" : r >= 50 ? "bg-approve" : r >= 25 ? "bg-redact" : "bg-allow";
  return (
    <div className={cx("flex items-center gap-2", className)} title={`Risk ${r}/100`}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
        <div className={cx("h-full rounded-full", tone)} style={{ width: `${r}%` }} />
      </div>
      <span className="tabular font-mono text-xs text-muted">{r}</span>
    </div>
  );
}

export function Bar({ value, max = 1, tone = "bg-brand", className }: { value: number; max?: number; tone?: string; className?: string }) {
  const p = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-full bg-surface-2", className)}>
      <div className={cx("h-full rounded-full transition-[width] duration-700", tone)} style={{ width: `${p}%` }} />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = "sm",
}: {
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
            value === o.value ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon?: ReactNode }) {
  return (
    <div className="card card-pad">
      <div className="flex items-center justify-between">
        <div className="label">{label}</div>
        {icon && <div className="text-faint">{icon}</div>}
      </div>
      <div className={cx("tabular mt-2 text-2xl font-semibold tracking-tight sm:text-3xl", tone)}>{value}</div>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}
