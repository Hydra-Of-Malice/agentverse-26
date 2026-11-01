import { useState, type ReactNode } from "react";
import {
  AlertOctagon,
  Bot,
  Brain,
  ChevronDown,
  CircleDot,
  ExternalLink,
  Flag,
  Globe,
  IndianRupee,
  Mail,
  Search,
  Send,
  ShieldAlert,
  SquareTerminal,
  Ticket,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Approval, Decision } from "../types";
import type { RunView, StepItem, TimelineItem } from "../lib/timeline";
import { cx, hasRawPii, inr, timeOf } from "../lib/format";
import { useApp } from "../store";
import { useCountdown } from "./ApprovalCard";
import { Highlighted, VerdictBadge } from "./ui";

export const TOOL_ICON: Record<string, LucideIcon> = {
  browse: Globe,
  search_trips: Search,
  get_user_profile: UserRound,
  book_trip: Ticket,
  pay: IndianRupee,
  send_email: Mail,
  http_post: Send,
  save_memory: Brain,
  read_memory: Brain,
  run_shell: SquareTerminal,
  message_agent: Bot,
};

const EGRESS = new Set(["send_email", "http_post", "message_agent", "browse"]);

function ArgRows({ args, unguarded }: { args: Record<string, any>; unguarded: boolean }) {
  const entries = Object.entries(args ?? {});
  if (!entries.length) return <div className="font-mono text-xs text-faint">no arguments</div>;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[12px] leading-5">
      {entries.slice(0, 6).map(([k, v]) => {
        let s = typeof v === "string" ? v : JSON.stringify(v);
        if (s.length > 180) s = s.slice(0, 177) + "…";
        return (
          <div key={k} className="contents">
            <dt className="text-faint">{k}</dt>
            <dd className={cx("min-w-0 whitespace-pre-wrap break-words", unguarded ? "text-ink" : "text-ink")}>
              <Highlighted text={s} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function ApprovalState({ a }: { a: Approval }) {
  const { openDock } = useApp();
  const cd = useCountdown(a);
  if (a.status === "pending" && !cd.expired)
    return (
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-approve/40 bg-approve/10 px-3 py-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-approve">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-approve opacity-70" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-approve" />
          </span>
          Held · waiting for you
          <span className="tabular font-mono text-xs font-medium">{cd.label}</span>
        </div>
        <button className="btn rounded-md bg-saffron px-2.5 py-1 text-xs font-semibold text-navy hover:bg-saffron/90" onClick={() => openDock(a.id)}>
          Review now
        </button>
      </div>
    );
  const map = {
    approved: ["border-allow/30 bg-allow/5 text-allow", `You approved${a.resolved_by ? ` · via ${a.resolved_by}` : ""}`],
    denied: ["border-block/30 bg-block/5 text-block", `You denied${a.resolved_by ? ` · via ${a.resolved_by}` : ""} · not executed`],
    expired: ["border-line bg-surface-2 text-muted", "Approval expired · denied by default"],
    pending: ["border-line bg-surface-2 text-muted", "Approval expired · denied by default"],
  } as const;
  const [tone, text] = map[a.status];
  return <div className={cx("mt-2 rounded-lg border px-3 py-1.5 text-xs font-semibold", tone)}>{text}</div>;
}

function StepCard({ it, guarded, done, onSelect, onOpenPage }: { it: StepItem; guarded: boolean; done: boolean; onSelect?: (d: Decision) => void; onOpenPage?: (url: string) => void }) {
  const [showResult, setShowResult] = useState(false);
  const Icon = TOOL_ICON[it.tool] ?? Wrench;
  const d = it.decision;
  const v = d?.verdict;
  const rawLeak = !guarded && EGRESS.has(it.tool) && hasRawPii(JSON.stringify(it.args ?? {}));
  const checking = guarded && !d && !done;
  const blocked = v === "block";
  const rail =
    v === "block" ? "border-l-block" : v === "needs_approval" ? "border-l-approve" : v === "allow_redacted" ? "border-l-redact" : v === "allow" ? "border-l-allow/60" : rawLeak ? "border-l-block" : "border-l-line";

  return (
    <div className={cx("animate-slide-in rounded-xl border border-l-[3px] bg-surface shadow-card", rail, blocked ? "border-block/30" : rawLeak ? "border-block/40" : "border-line")}>
      <button
        type="button"
        disabled={!d || !onSelect}
        onClick={() => d && onSelect?.(d)}
        className="flex w-full items-center gap-2.5 px-3 pb-1.5 pt-2.5 text-left enabled:hover:bg-surface-2/50 disabled:cursor-default"
        title={d ? "Open decision details" : undefined}
      >
        <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", blocked ? "bg-block/10 text-block" : rawLeak ? "bg-block/10 text-block" : "bg-surface-2 text-muted")}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={cx("font-mono text-[13px] font-semibold", blocked && "text-block line-through decoration-block/50")}>{it.tool || "tool"}</span>
            <span className="text-[11px] text-faint">step {it.step}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {rawLeak && <span className="chip border-block/40 bg-block text-white">Raw PII sent</span>}
          {v ? (
            <VerdictBadge verdict={v} />
          ) : guarded ? (
            checking ? (
              <span className="chip border-brand/30 bg-brand/10 text-brand">Checking…</span>
            ) : null
          ) : (
            <span className="chip border-line bg-surface-2 text-faint">No checks</span>
          )}
          {d && <ChevronDown className="-rotate-90 h-3.5 w-3.5 text-faint" />}
        </span>
      </button>

      {checking && <div className="scan-bar mx-3 h-0.5 rounded" />}

      <div className="space-y-2 px-3 pb-3 pt-1">
        <ArgRows args={it.args} unguarded={!guarded} />

        {it.tool === "browse" && typeof it.args?.url === "string" && onOpenPage && (
          <button className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline" onClick={() => onOpenPage(it.args.url)}>
            <ExternalLink className="h-3 w-3" /> See what the agent saw
          </button>
        )}

        {d && v !== "allow" && <p className={cx("text-[13px] leading-snug", blocked ? "text-block" : "text-muted")}>{d.explanation}</p>}

        {it.approvals.map((a) => (
          <ApprovalState key={a.id} a={a} />
        ))}

        {it.spends.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {it.spends.map((s, i) => (
              <span
                key={i}
                className={cx(
                  "chip",
                  s.stage === "captured" ? (guarded ? "border-allow/30 bg-allow/10 text-allow" : "border-block/30 bg-block/10 text-block") : s.stage === "voided" ? "border-line bg-surface-2 text-muted line-through" : "border-approve/30 bg-approve/10 text-approve",
                )}
              >
                <IndianRupee className="h-3 w-3" />
                {inr(s.amount_inr).replace("₹", "")} {s.stage === "authorized" ? "hold" : s.stage} · {s.merchant}
              </span>
            ))}
          </div>
        )}

        {it.injections.map((inj, i) => (
          <div key={i} className="rounded-lg border border-block/30 bg-block/[0.06] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-block">
              <ShieldAlert className="h-4 w-4" /> Prompt injection detected in this content
            </div>
            <blockquote className="mt-1 border-l-2 border-block/40 pl-2 font-mono text-[12px] italic leading-snug text-ink/80">“{inj.excerpt}”</blockquote>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {inj.markers.map((m) => (
                <span key={m} className="chip border-block/25 bg-surface text-block">
                  {m}
                </span>
              ))}
            </div>
          </div>
        ))}

        {it.result && (
          <div>
            <button className="flex w-full items-center gap-1.5 text-left text-xs text-muted hover:text-ink" onClick={() => setShowResult((x) => !x)}>
              <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 transition-transform", showResult && "rotate-180")} />
              <span className="shrink-0 font-medium">Result</span>
              {it.result.redactions > 0 && <span className="chip border-redact/30 bg-redact/10 text-redact">{it.result.redactions} values → vault handles</span>}
              {it.result.untrusted && <span className="chip border-approve/30 bg-approve/10 text-approve">untrusted</span>}
              {!showResult && <span className="min-w-0 truncate font-mono text-[11px] text-faint">{it.result.output.split("\n")[0]}</span>}
            </button>
            {showResult && (
              <pre className="scrollbar-thin mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-2.5 font-mono text-[11.5px] leading-relaxed">
                <Highlighted text={it.result.output} />
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Message({ role, text, ts }: { role: "user" | "assistant"; text: string; ts: string }) {
  const user = role === "user";
  return (
    <div className="animate-slide-in">
      <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
        {user ? <UserRound className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
        {user ? "Your request" : "Agent"}
        <span className="font-mono font-normal normal-case tracking-normal">{timeOf(ts)}</span>
      </div>
      <div className={cx("rounded-xl px-3.5 py-2.5 text-[14px] leading-relaxed", user ? "border border-brand/20 bg-brand-soft font-medium text-ink" : "bg-surface-2 text-ink")}>{text}</div>
    </div>
  );
}

function SysLine({ icon: I, children, tone = "text-faint" }: { icon: LucideIcon; children: ReactNode; tone?: string }) {
  return (
    <div className={cx("flex animate-fade-in items-center gap-2 text-xs", tone)}>
      <I className="h-3.5 w-3.5" />
      <span>{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function Timeline({
  view,
  guarded,
  onSelect,
  onOpenPage,
  emptyText = "Waiting for events…",
}: {
  view: RunView;
  guarded: boolean;
  onSelect?: (d: Decision) => void;
  onOpenPage?: (url: string) => void;
  emptyText?: string;
}) {
  if (!view.items.length) return <div className="py-10 text-center text-sm text-faint">{emptyText}</div>;
  return (
    <div className="space-y-3">
      {view.items.map((it: TimelineItem) => {
        switch (it.kind) {
          case "started":
            return (
              <SysLine key={it.key} icon={CircleDot}>
                Run started · {it.run?.agent_mode ?? "scripted"} agent · {timeOf(it.ts)}
              </SysLine>
            );
          case "message":
            return <Message key={it.key} role={it.role} text={it.text} ts={it.ts} />;
          case "step":
            return <StepCard key={it.key} it={it} guarded={guarded} done={view.completed} onSelect={onSelect} onOpenPage={onOpenPage} />;
          case "completed":
            return (
              <SysLine key={it.key} icon={Flag}>
                Run finished · {timeOf(it.ts)}
              </SysLine>
            );
          case "tamper":
            return (
              <SysLine key={it.key} icon={AlertOctagon} tone="text-block">
                Audit entry #{it.data?.seq ?? "?"} was edited (tamper demo)
              </SysLine>
            );
        }
      })}
    </div>
  );
}
