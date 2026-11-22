import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Clock, Lock, ShieldAlert, Square, Volume2, X } from "lucide-react";
import type { Approval } from "../types";
import { useApp } from "../store";
import { useNow } from "../lib/hooks";
import { cx, timeOf } from "../lib/format";
import { readbackScript, speak, speechSupported } from "../lib/speech";
import { ReadbackList } from "./Readback";
import { CopyButton, OwaspChip, SeverityChip } from "./ui";
import { PolicyCite } from "./PolicyCite";

const ACTION_TITLE: Record<string, string> = {
  send_email: "send an email",
  pay: "make a payment",
  http_post: "send data to a website",
  book_trip: "book a trip",
  save_memory: "save something to its long-term memory",
  read_memory: "read its memory",
  run_shell: "run a shell command",
  message_agent: "message another agent",
  browse: "open a web page",
  search_trips: "search for trips",
  get_user_profile: "read your profile",
};

export function actionTitle(tool: string): string {
  return ACTION_TITLE[tool] ?? `use the ${tool} tool`;
}

function fmtLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function useCountdown(a: Approval) {
  const now = useNow(500);
  const end = new Date(a.expires_at).getTime();
  const start = new Date(a.created_at).getTime();
  const left = end - now;
  const total = Math.max(1, end - start);
  return { left, frac: Math.max(0, Math.min(1, left / total)), expired: left <= 0, label: fmtLeft(left) };
}

export function ApprovalCard({ approval, variant = "inline", onDone }: { approval: Approval; variant?: "inline" | "modal"; onDone?: () => void }) {
  const { resolve } = useApp();
  const [busy, setBusy] = useState<"approve" | "deny" | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [showFindings, setShowFindings] = useState(false);
  const stopRef = useRef<() => void>(() => {});
  const cd = useCountdown(approval);
  const pending = approval.status === "pending" && !cd.expired;
  const highRisk = approval.risk >= 70;
  const digest = approval.action?.digest ?? "";

  useEffect(() => () => stopRef.current(), []);

  const toggleSpeak = () => {
    if (speaking) {
      stopRef.current();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    stopRef.current = speak(readbackScript(approval.readback), () => setSpeaking(false));
  };

  const act = async (approve: boolean) => {
    stopRef.current();
    setSpeaking(false);
    setBusy(approve ? "approve" : "deny");
    const r = await resolve(approval, approve, "web");
    setBusy(null);
    if (r) onDone?.();
  };

  const statusBanner =
    approval.status === "approved"
      ? { tone: "border-line bg-surface-2 text-ink", text: `Approved${approval.resolved_by ? ` via ${approval.resolved_by}` : ""} at ${timeOf(approval.resolved_at)}` }
      : approval.status === "denied"
        ? { tone: "border-safe/40 bg-safe/10 text-safe", text: `Denied${approval.resolved_by ? ` via ${approval.resolved_by}` : ""} at ${timeOf(approval.resolved_at)}. Nothing was sent.` }
        : approval.status === "expired" || cd.expired
          ? { tone: "border-line bg-surface-2 text-muted", text: "Expired. Kavach denied it by default." }
          : null;

  return (
    <div
      className={cx(
        "overflow-hidden rounded-2xl border bg-surface",
        pending ? "border-approve/50 shadow-glow" : "border-line shadow-card",
        variant === "modal" && "flex min-h-0 flex-1 flex-col",
      )}
    >
      {/* header band */}
      <div className="relative shrink-0 bg-gradient-to-b from-saffron/[0.10] to-transparent px-4 pb-3 pt-4 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[13px] font-medium text-saffron">
              <ShieldAlert className="h-4 w-4" />
              Kavach needs your OK
            </div>
            <h2 className="mt-1.5 font-display text-[22px] leading-tight tracking-[-0.015em] sm:text-[26px]">
              Your agent wants to {actionTitle(approval.action?.tool ?? "")}
            </h2>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span
              className={cx("chip px-2 py-1 text-xs", highRisk ? "border-block/40 bg-block/10 text-block" : "border-approve/40 bg-approve/10 text-approve")}
              title="Risk score 0–100"
            >
              Risk {approval.risk}/100
            </span>
            {approval.status === "pending" && (
              <span className={cx("tabular inline-flex items-center gap-1 font-mono text-sm font-semibold", cd.left < 20_000 ? "text-block" : "text-ink")}>
                <Clock className="h-3.5 w-3.5" />
                {cd.expired ? "0:00" : cd.label}
              </span>
            )}
          </div>
        </div>
        {approval.status === "pending" && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-approve/15">
            <div className={cx("h-full transition-[width] duration-500 ease-linear", cd.left < 20_000 ? "bg-block" : "bg-saffron")} style={{ width: `${cd.frac * 100}%` }} />
          </div>
        )}
      </div>

      {/* body */}
      <div className={cx("space-y-4 px-4 py-4 sm:px-6 sm:py-5", variant === "modal" && "scrollbar-thin min-h-0 flex-1 overflow-y-auto")}>
        <ReadbackList segments={approval.readback} size="lg" />

        {approval.explanation && (
          <div className="rounded-xl bg-surface-2 px-4 py-3">
            <div className="label mb-1">In plain words</div>
            <p className="text-[15px] leading-relaxed text-ink">{approval.explanation}</p>
          </div>
        )}

        {approval.findings?.length > 0 && (
          <div>
            <button className="flex items-center gap-1 text-xs font-medium text-muted hover:text-ink" onClick={() => setShowFindings((v) => !v)}>
              <ChevronDown className={cx("h-3.5 w-3.5 transition-transform", showFindings && "rotate-180")} />
              {approval.findings.length} check{approval.findings.length > 1 ? "s" : ""} fired
            </button>
            {showFindings && (
              <ul className="mt-2 space-y-1.5">
                {approval.findings.map((f, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-1.5 text-sm">
                    <SeverityChip severity={f.severity} />
                    <OwaspChip id={f.owasp} />
                    <PolicyCite finding={f} />
                    <span className="font-mono text-xs text-muted">{f.rule}</span>
                    <span className="w-full text-[13px] text-ink sm:w-auto">{f.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-start gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-[13px] text-muted">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <p className="min-w-0">
            Approval is bound to digest{" "}
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
              <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px] text-ink" title={digest}>
                {digest.length > 26 ? `${digest.slice(0, 26)}…` : digest}
              </code>
              <CopyButton text={digest} />
            </span>
            : if the agent changes anything after you approve, Kavach refuses to send it.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            Run{" "}
            <Link to={`/runs/${approval.run_id}`} className="font-mono text-brand hover:underline">
              {approval.run_id}
            </Link>{" "}
            · requested {timeOf(approval.created_at)}
          </span>
          <span className="font-mono">{approval.id}</span>
        </div>
      </div>

      {/* footer */}
      <div className={cx("shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-6", variant === "modal" && "safe-bottom")}>
        {statusBanner ? (
          <div className={cx("rounded-lg border px-3 py-2.5 text-sm font-medium", statusBanner.tone)}>{statusBanner.text}</div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {speechSupported() && (
              <button type="button" onClick={toggleSpeak} className="btn-outline order-last sm:order-first" aria-pressed={speaking}>
                {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {speaking ? "Stop" : "Read aloud"}
              </button>
            )}
            <div className="grid flex-1 grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => act(false)}
                className={cx(highRisk ? "btn-danger" : "btn-outline", "py-3 text-base")}
              >
                <X className="h-5 w-5" />
                {busy === "deny" ? "Denying…" : "Deny"}
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => act(true)}
                className={cx(highRisk ? "btn-outline" : "btn-allow", "py-3 text-base")}
              >
                <Check className="h-5 w-5" />
                {busy === "approve" ? "Approving…" : highRisk ? "Approve anyway" : "Approve"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
