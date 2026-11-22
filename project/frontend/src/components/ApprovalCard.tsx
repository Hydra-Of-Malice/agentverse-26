import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Clock, Lock, Mic, MicOff, ShieldAlert, Square, Volume2, X } from "lucide-react";
import type { Approval } from "../types";
import { useApp } from "../store";
import { useNow } from "../lib/hooks";
import { cx, timeOf } from "../lib/format";
import { readbackScript, speak, speechSupported } from "../lib/speech";
import { LANGS, actionTitleFor, t, translateExplanation, translateSegments, useLang, type Lang } from "../lib/i18n";
import { challengeFor, interpret, listen, recognitionSupported } from "../lib/voice";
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

/**
 * What the microphone is doing. `heard` keeps the final transcript on screen with the outcome (a decision was
 * sent, the amount was missing, or nothing was understood); `error` means the microphone itself failed.
 */
interface VoiceState {
  state: "idle" | "listening" | "heard" | "error";
  transcript: string;
  message?: string;
}

const VOICE_IDLE: VoiceState = { state: "idle", transcript: "" };

export function ApprovalCard({ approval, variant = "inline", onDone }: { approval: Approval; variant?: "inline" | "modal"; onDone?: () => void }) {
  const { resolve } = useApp();
  const [lang, setLang] = useLang();
  const [busy, setBusy] = useState<"approve" | "deny" | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [voice, setVoice] = useState<VoiceState>(VOICE_IDLE);
  const [showFindings, setShowFindings] = useState(false);
  const stopRef = useRef<() => void>(() => {}); // text-to-speech
  const stopListenRef = useRef<() => void>(() => {}); // speech recognition
  const cd = useCountdown(approval);
  const pending = approval.status === "pending" && !cd.expired;
  const highRisk = approval.risk >= 70;
  const digest = approval.action?.digest ?? "";
  const tool = approval.action?.tool ?? "";
  const hi = lang === "hi";
  const deva = hi ? "font-deva" : "";
  const canListen = recognitionSupported();
  const challenge = challengeFor(approval);
  const listening = voice.state === "listening";

  useEffect(
    () => () => {
      stopRef.current();
      stopListenRef.current();
    },
    [],
  );

  const stopSpeaking = () => {
    stopRef.current();
    setSpeaking(false);
  };

  // Back to idle only when we were still waiting for speech: a decision or message already on screen stays.
  const stopListening = () => {
    setVoice((v) => (v.state === "listening" ? VOICE_IDLE : v));
    stopListenRef.current();
  };

  const toggleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      return;
    }
    stopListening();
    setSpeaking(true);
    stopRef.current = speak(readbackScript(approval.readback, undefined, lang, canListen), () => setSpeaking(false), lang);
  };

  const act = async (approve: boolean, via: "web" | "voice" = "web") => {
    stopSpeaking();
    stopListening();
    setBusy(approve ? "approve" : "deny");
    const r = await resolve(approval, approve, via);
    setBusy(null);
    if (r) onDone?.();
  };

  /**
   * One listening turn. Deny wins over approve; approve goes through only with the challenge digits (the payment
   * amount) in the same utterance, or when the action has no amount. Anything else is reported, never acted on.
   */
  const toggleListen = () => {
    if (listening) {
      stopListening();
      return;
    }
    stopSpeaking();
    const spokenLang: Lang = lang;
    setVoice({ state: "listening", transcript: "" });
    stopListenRef.current = listen({
      lang: spokenLang,
      onResult: (text, final) => {
        if (!final) {
          setVoice({ state: "listening", transcript: text });
          return;
        }
        const r = interpret(text, spokenLang, challenge);
        if (r.intent === "deny") {
          setVoice({ state: "heard", transcript: r.heard });
          void act(false, "voice");
          return;
        }
        if (r.intent === "approve" && r.challengeMet) {
          setVoice({ state: "heard", transcript: r.heard });
          void act(true, "voice");
          return;
        }
        setVoice({ state: "heard", transcript: r.heard, message: t(r.intent === "approve" ? "need_amount" : "not_understood", spokenLang) });
      },
      onError: (err) => {
        if (err === "aborted") return; // our own stop
        if (err === "no-speech") {
          setVoice((v) => ({ state: "heard", transcript: v.transcript, message: t("not_understood", spokenLang) }));
          return;
        }
        setVoice((v) => ({ state: "error", transcript: v.transcript, message: t("mic_error", spokenLang) }));
      },
      // ended (timeout, or the browser gave up) without a final transcript: say so rather than go quiet
      onEnd: () => setVoice((v) => (v.state === "listening" ? { state: "heard", transcript: v.transcript, message: t("not_understood", spokenLang) } : v)),
    });
  };

  const switchLang = (l: Lang) => {
    if (l === lang) return;
    stopSpeaking();
    stopListening();
    setLang(l);
  };

  const via = approval.resolved_by ? t("via", lang, { by: approval.resolved_by }) : "";
  const statusBanner =
    approval.status === "approved"
      ? { tone: "border-line bg-surface-2 text-ink", text: t("approved_at", lang, { via, time: timeOf(approval.resolved_at) }) }
      : approval.status === "denied"
        ? { tone: "border-safe/40 bg-safe/10 text-safe", text: t("denied_at", lang, { via, time: timeOf(approval.resolved_at) }) }
        : approval.status === "expired" || cd.expired
          ? { tone: "border-line bg-surface-2 text-muted", text: t("expired", lang) }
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
            <div className={cx("flex items-center gap-2 text-[13px] font-medium text-saffron", deva)}>
              <ShieldAlert className="h-4 w-4" />
              {t("needs_ok", lang)}
            </div>
            <h2 className={cx("mt-1.5 text-[22px] leading-tight tracking-[-0.015em] sm:text-[26px]", hi ? "font-deva" : "font-display")} lang={lang}>
              {t("wants_to", lang)} {actionTitleFor(tool, lang, actionTitle(tool))}
            </h2>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <div role="group" aria-label={t("language", lang)} className="inline-flex rounded-md border border-line bg-surface p-0.5 text-[11px] leading-4">
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={lang === l.id}
                  lang={l.id}
                  onClick={() => switchLang(l.id)}
                  className={cx(
                    "rounded px-1.5 py-0.5 font-medium transition-colors",
                    l.id === "hi" && "font-deva",
                    lang === l.id ? "bg-ink text-bg" : "text-muted hover:text-ink",
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <span
              className={cx("chip px-2 py-1 text-xs", deva, highRisk ? "border-block/40 bg-block/10 text-block" : "border-approve/40 bg-approve/10 text-approve")}
              title={t("risk_title", lang)}
            >
              {t("risk", lang)} {approval.risk}/100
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
      <div className={cx("space-y-4 px-4 py-4 sm:px-6 sm:py-5", variant === "modal" && "scrollbar-thin min-h-0 flex-1 overflow-y-auto")} lang={lang}>
        <ReadbackList segments={translateSegments(approval.readback, lang)} size="lg" lang={lang} />

        {approval.explanation && (
          <div className="rounded-xl bg-surface-2 px-4 py-3">
            <div className={cx("label mb-1", deva)}>{t("plain_words", lang)}</div>
            <p className={cx("text-[15px] leading-relaxed text-ink", deva)}>{translateExplanation(approval.explanation, lang)}</p>
          </div>
        )}

        {approval.findings?.length > 0 && (
          <div>
            <button className={cx("flex items-center gap-1 text-xs font-medium text-muted hover:text-ink", deva)} onClick={() => setShowFindings((v) => !v)}>
              <ChevronDown className={cx("h-3.5 w-3.5 transition-transform", showFindings && "rotate-180")} />
              {approval.findings.length} {t(approval.findings.length > 1 ? "checks_fired" : "check_fired", lang)}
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
          <p className={cx("min-w-0", deva)}>
            {t("bound_to", lang)}{" "}
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
              <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px] text-ink" title={digest}>
                {digest.length > 26 ? `${digest.slice(0, 26)}…` : digest}
              </code>
              <CopyButton text={digest} />
            </span>
            {t("bound_note", lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className={deva}>
            {t("run", lang)}{" "}
            <Link to={`/runs/${approval.run_id}`} className="font-mono text-brand hover:underline">
              {approval.run_id}
            </Link>{" "}
            · {t("requested", lang)} {timeOf(approval.created_at)}
          </span>
          <span className="font-mono">{approval.id}</span>
        </div>
      </div>

      {/* footer */}
      <div className={cx("shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-6", variant === "modal" && "safe-bottom")} lang={lang}>
        {statusBanner ? (
          <div className={cx("rounded-lg border px-3 py-2.5 text-sm font-medium", statusBanner.tone, deva)}>{statusBanner.text}</div>
        ) : (
          <>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {(speechSupported() || canListen) && (
                <div className="order-last flex gap-2 sm:order-first">
                  {speechSupported() && (
                    <button type="button" onClick={toggleSpeak} className={cx("btn-outline flex-1 sm:flex-initial", deva)} aria-pressed={speaking}>
                      {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      {speaking ? t("stop", lang) : t("read_aloud", lang)}
                    </button>
                  )}
                  {canListen && (
                    <button
                      type="button"
                      onClick={toggleListen}
                      disabled={!!busy}
                      className={cx("btn-outline flex-1 sm:flex-initial", listening && "border-saffron/60 text-saffron", deva)}
                      aria-pressed={listening}
                    >
                      {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      {listening ? t("stop", lang) : t("speak", lang)}
                    </button>
                  )}
                </div>
              )}
              <div className="grid flex-1 grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => act(false)}
                  className={cx(highRisk ? "btn-danger" : "btn-outline", "py-3 text-base", deva)}
                >
                  <X className="h-5 w-5" />
                  {busy === "deny" ? t("denying", lang) : t("deny", lang)}
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => act(true)}
                  className={cx(highRisk ? "btn-outline" : "btn-allow", "py-3 text-base", deva)}
                >
                  <Check className="h-5 w-5" />
                  {busy === "approve" ? t("approving", lang) : highRisk ? t("approve_anyway", lang) : t("approve", lang)}
                </button>
              </div>
            </div>

            {voice.state !== "idle" && (
              <div
                role="status"
                aria-live="polite"
                className={cx(
                  "mt-2 rounded-lg border px-3 py-2 text-[13px]",
                  voice.state === "error" ? "border-block/40 bg-block/10 text-block" : "border-line bg-surface-2 text-ink",
                  deva,
                )}
              >
                {listening && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="relative flex h-2 w-2" aria-hidden>
                      <span className="absolute inline-flex h-full w-full rounded-full bg-saffron opacity-75 motion-safe:animate-ping" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-saffron" />
                    </span>
                    <span className="font-medium">{t("listening", lang)}</span>
                    <span className="text-muted">{t(challenge ? "say_approve_amount" : "say_approve", lang, { x: challenge ?? "" })}</span>
                  </div>
                )}
                {voice.transcript && (
                  <div className={cx("text-muted", listening && "mt-1")}>
                    {t("heard", lang)}: “{voice.transcript}”
                  </div>
                )}
                {voice.message && <div className={cx(voice.transcript && "mt-1")}>{voice.message}</div>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
