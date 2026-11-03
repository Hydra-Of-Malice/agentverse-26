import { useEffect, useRef, useState, type ReactNode } from "react";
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
    <span className="chip border-line bg-surface-2 text-muted" title={`OWASP Agentic Top 10 · ${id} ${OWASP_NAMES[id]}`}>
      <span className="font-mono">{id}</span>
      {withName && <span className="font-normal opacity-80">· {OWASP_NAMES[id]}</span>}
    </span>
  );
}

const STATUS_META: Record<RunStatus, { label: string; tone: string; pulse?: boolean }> = {
  running: { label: "Running", tone: "text-ink bg-surface-2 border-line", pulse: true },
  waiting_approval: { label: "Waiting for you", tone: "text-approve bg-approve/10 border-approve/40", pulse: true },
  completed: { label: "Completed", tone: "text-muted bg-transparent border-line" },
  failed: { label: "Failed", tone: "text-harm bg-harm/10 border-harm/30" },
};

export function RunStatusPill({ status }: { status: RunStatus }) {
  const m = STATUS_META[status] ?? STATUS_META.completed;
  return (
    <span className={cx("chip", m.tone)}>
      {m.pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-saffron opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-saffron" />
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
        on ? "border-safe/40 bg-safe/10 text-safe" : "border-line bg-surface-2 text-muted",
        size === "md" && "px-2 py-1 text-xs",
      )}
    >
      <span className={cx("h-1.5 w-1.5 rounded-full", on ? "bg-safe" : "border border-faint")} />
      {on ? "With Kavach" : "Without Kavach"}
    </span>
  );
}

export function CopyButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = state === "done" ? "Copied" : state === "failed" ? "Copy failed, select the text instead" : label ?? "Copy";
  return (
    <button
      type="button"
      className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink", className)}
      onClick={async (ev) => {
        ev.stopPropagation();
        let ok = false;
        try {
          await navigator.clipboard.writeText(text);
          ok = true;
        } catch {
          // insecure origin or permission denied: the legacy path, which reports failure by returning false
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            ok = document.execCommand("copy");
          } catch {
            ok = false;
          }
          ta.remove();
        }
        setState(ok ? "done" : "failed");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), ok ? 1400 : 2600);
      }}
      aria-label={shown}
      title={shown}
    >
      {state === "done" ? <Check className="h-3.5 w-3.5 text-safe" /> : <Copy className={cx("h-3.5 w-3.5", state === "failed" && "text-harm")} />}
      {label && <span className={cx(state === "failed" && "text-harm")}>{state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}</span>}
      <span className="sr-only" aria-live="polite">
        {state === "idle" ? "" : shown}
      </span>
    </button>
  );
}

export function CodeBlock({ code, lang, title }: { code: string; lang?: string; title?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-navy text-[12.5px] text-zinc-100 dark:border-white/10">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <span className="flex items-center gap-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <i className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <i className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <i className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </span>
          <span className="font-mono text-[11.5px] text-zinc-400">{title ?? lang}</span>
        </span>
        <CopyButton text={code} label="Copy" className="text-zinc-400 hover:bg-white/10 hover:text-white" />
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

/** Highlights vault handles (quiet) and raw PII-looking values (loud: real data in the clear). */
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
          isHandle ? "bg-redact/10 text-redact" : "bg-harm/10 text-harm underline decoration-harm/60 decoration-wavy underline-offset-2",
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

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[26px] leading-[1.1] tracking-[-0.02em] sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-muted">{subtitle}</p>}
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
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink">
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

export function Bar({ value, max = 1, tone = "bg-ink", className }: { value: number; max?: number; tone?: string; className?: string }) {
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
  disabled = false,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-surface-2/70 p-0.5 dark:bg-bg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          disabled={disabled || o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
            value === o.value ? "bg-surface text-ink shadow-card dark:bg-surface-2" : "text-muted hover:text-ink",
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
        <div className="text-[13px] text-muted">{label}</div>
        {icon && <div className="text-faint">{icon}</div>}
      </div>
      <div className={cx("mt-3 font-display text-[28px] leading-none tracking-[-0.02em] sm:text-[32px]", tone)}>{value}</div>
      {sub && <div className="mt-2 text-xs text-faint">{sub}</div>}
    </div>
  );
}
