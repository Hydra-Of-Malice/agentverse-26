import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Lock, RotateCcw, Save, ShieldCheck } from "lucide-react";
import { api } from "../api";
import type { LintFinding } from "../types";
import { useApp } from "../store";
import { useAsync, useLocalState } from "../lib/hooks";
import { cx } from "../lib/format";
import { ErrorNote, PageHeader, Spinner } from "../components/ui";

const LINT_TONE: Record<LintFinding["severity"], string> = {
  error: "border-block bg-block text-bg",
  warning: "border-approve/40 bg-approve/10 text-approve",
  info: "border-line bg-surface-2 text-muted",
};

/** Deterministic policy lint: errors stop a save, warnings mean a protection is weaker than the default. */
function LintPanel({ findings, ran, onJump }: { findings: LintFinding[]; ran: boolean; onJump: (line: number) => void }) {
  if (!ran) return null;
  const counts = findings.reduce(
    (acc, f) => ({ ...acc, [f.severity]: acc[f.severity] + 1 }),
    { error: 0, warning: 0, info: 0 } as Record<LintFinding["severity"], number>,
  );
  return (
    <div className="mb-3 rounded-xl border border-line bg-surface px-4 py-3" data-testid="policy-lint" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <ShieldCheck className="h-4 w-4 text-saffron" /> Policy lint
        {findings.length === 0 ? (
          <span className="chip border-safe/40 bg-safe/10 text-safe">no findings</span>
        ) : (
          (["error", "warning", "info"] as const).map(
            (s) =>
              counts[s] > 0 && (
                <span key={s} className={cx("chip", LINT_TONE[s])}>
                  {counts[s]} {s}
                  {counts[s] > 1 && s !== "info" ? "s" : ""}
                </span>
              ),
          )
        )}
        <span className="text-xs font-normal text-muted">
          Deterministic checks (KP001–KP014): a weak default, a limit that can never fire, a public mail domain on the trusted list.
        </span>
      </div>
      {findings.length > 0 && (
        <ul className="mt-2 space-y-1">
          {findings.map((f) => (
            <li key={`${f.code}-${f.ref ?? ""}-${f.line ?? ""}`} className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className={cx("chip uppercase tracking-wide", LINT_TONE[f.severity])}>{f.severity}</span>
              <span className="font-mono text-xs text-muted">{f.code}</span>
              {f.line ? (
                <button type="button" className="font-mono text-xs text-brand underline-offset-2 hover:underline" onClick={() => onJump(f.line!)}>
                  L{f.line}
                </button>
              ) : null}
              <span>{f.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const LINE_H = 20; // px, shared by gutter and textarea

export default function Policy() {
  // The hosted public demo serves the policy read-only to visitors (PUT /api/policy answers 403); the operator token unlocks it.
  const { toast, health, locked } = useApp();
  const readOnly = locked;
  const doc = useAsync(() => api.policy(), []);
  // Tab moves focus by default so the editor is never a keyboard trap; indenting with Tab is opt-in.
  const [tabIndents, setTabIndents] = useLocalState("kavach-policy-tab-indents", false);
  const tabEscaped = useRef(false);
  const [text, setText] = useState("");
  const [orig, setOrig] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [lint, setLint] = useState<LintFinding[]>([]);
  const [lintRan, setLintRan] = useState(false);
  const [params] = useSearchParams();
  const wantedLine = Number(params.get("line")) || 0;
  const [highlight, setHighlight] = useState<number | null>(null);
  const jumped = useRef<number | null>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (doc.data && !orig) {
      setText(doc.data.yaml);
      setOrig(doc.data.yaml);
    }
  }, [doc.data, orig]);

  // Lint the saved policy once it is loaded, then every draft 600 ms after the last edit.
  useEffect(() => {
    if (!doc.data) return;
    let stale = false;
    const run = async () => {
      try {
        const r = text === orig || !text ? await api.lintSaved() : await api.lintDraft(text);
        if (!stale) {
          setLint(r.findings ?? []);
          setLintRan(true);
        }
      } catch {
        /* lint is advisory; a failed call keeps the previous findings */
      }
    };
    const timer = setTimeout(run, text === orig ? 0 : 600);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [doc.data, text, orig]);

  // A finding's policy.yaml:L42 chip links here with ?line=42: scroll to it and highlight it once.
  useEffect(() => {
    if (!wantedLine || !orig || jumped.current === wantedLine) return;
    jumped.current = wantedLine;
    setHighlight(wantedLine);
    const el = ta.current;
    if (!el) return;
    const lines = orig.split("\n");
    const pos = lines.slice(0, wantedLine - 1).reduce((a, l) => a + l.length + 1, 0);
    el.setSelectionRange(pos, pos + (lines[wantedLine - 1]?.length ?? 0));
    el.scrollTop = Math.max(0, (wantedLine - 4) * LINE_H);
  }, [wantedLine, orig]);

  const dirty = !readOnly && text !== orig;
  const canSave = dirty && !saving;
  const lineCount = text.split("\n").length;
  const errorLines = useMemo(() => {
    const s = new Set<number>();
    for (const e of errors) {
      const m = e.match(/line\s+(\d+)/i);
      if (m) s.add(Number(m[1]));
    }
    return s;
  }, [errors]);

  const save = async () => {
    if (readOnly) return;
    setSaving(true);
    try {
      const r = await api.savePolicy(text);
      setErrors(r.errors ?? []);
      if (r.ok) {
        setOrig(text);
        setSavedAt(Date.now());
        toast({ tone: "safe", title: "Policy saved", body: "New rules apply from the next run. A run already in progress keeps the policy it started with." });
        const fresh = await api.policy();
        doc.setData(fresh);
      }
    } catch (e: any) {
      setErrors([
        e?.status === 409
          ? "A run is still in progress or waiting for your approval. Finish or resolve it first; the new policy then applies from the next run."
          : e?.status === 403
            ? "This server serves the policy read-only."
            : (e?.message ?? String(e)),
      ]);
    } finally {
      setSaving(false);
    }
  };

  const jumpTo = (line: number) => {
    const el = ta.current;
    if (!el) return;
    const lines = text.split("\n");
    const pos = lines.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0);
    el.focus();
    el.setSelectionRange(pos, pos + (lines[line - 1]?.length ?? 0));
    el.scrollTop = Math.max(0, (line - 4) * LINE_H);
  };

  const summary = doc.data?.summary;

  return (
    <div>
      <PageHeader
        title="Policy"
        subtitle="Deterministic rules Kavach enforces outside the model: tool allow/deny, destination allowlists, which data classes may go where, spend limits. Every finding carries an OWASP ASI tag. Each run keeps the policy it started with; saved changes apply from the next run."
        actions={
          <>
            {readOnly ? (
              <span className="chip border-line bg-surface-2 px-2 py-1 text-xs text-muted">
                <Lock className="h-3.5 w-3.5" /> Read-only
              </span>
            ) : (
              <>
                <button className="btn-outline" disabled={!canSave} onClick={() => (setText(orig), setErrors([]))}>
                  <RotateCcw className="h-4 w-4" /> Revert
                </button>
                <button className="btn-primary" disabled={!canSave} onClick={save}>
                  {saving ? <Spinner /> : <Save className="h-4 w-4" />} Save
                </button>
              </>
            )}
          </>
        }
      />

      {summary && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="chip border-line bg-surface-2 px-2 py-1 text-xs text-ink">
            <b className="tabular">{summary.tools}</b> tools
          </span>
          <span className="chip border-line bg-surface-2 px-2 py-1 text-xs text-ink">
            <b className="tabular">{summary.rules}</b> rules
          </span>
          <span className="chip border-line bg-surface px-2 py-1 text-xs text-muted">
            <b className="tabular text-ink">{summary.data_classes.length}</b> data classes
          </span>
          {summary.data_classes.map((d) => (
            <span key={d} className="chip border-redact/30 bg-redact/10 font-mono text-redact">
              {d}
            </span>
          ))}
        </div>
      )}

      {readOnly && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-[13px] text-muted" id="policy-readonly-note">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This is the public demo, so the policy is read-only for visitors.{" "}
            {health?.unlockable ? "Unlock with the operator token (top right) to edit it here, or run" : "Run"} Kavach locally to edit it: changes are
            validated and apply from the next run.
          </span>
        </div>
      )}

      {doc.error && <ErrorNote error={doc.error} onRetry={doc.reload} />}

      <LintPanel findings={lint} ran={lintRan} onJump={jumpTo} />

      {errors.length > 0 && (
        <div className="mb-3 animate-fade-in rounded-xl border border-harm/40 bg-harm/[0.05] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-harm">
            <AlertCircle className="h-4 w-4" /> Not saved: {errors.length} error{errors.length > 1 ? "s" : ""}
          </div>
          <ul className="mt-1.5 space-y-0.5">
            {errors.map((e, i) => {
              const m = e.match(/line\s+(\d+)/i);
              return (
                <li key={i} className="font-mono text-[12.5px] text-harm">
                  {m ? (
                    <button className="text-left underline-offset-2 hover:underline" onClick={() => jumpTo(Number(m[1]))}>
                      {e}
                    </button>
                  ) : (
                    e
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className={cx("overflow-hidden rounded-xl border bg-surface shadow-card", errors.length ? "border-harm/40" : "border-line")}>
        <div className="flex items-center justify-between border-b border-line bg-surface-2/60 px-3 py-1.5 text-xs text-muted">
          <span className="font-mono">policy.yaml</span>
          <span className="flex items-center gap-2">
            {dirty ? (
              <span className="text-approve">● unsaved changes</span>
            ) : savedAt ? (
              <span className="inline-flex items-center gap-1 text-safe">
                <CheckCircle2 className="h-3.5 w-3.5" /> saved
              </span>
            ) : null}
            {!readOnly && (
              <>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-saffron"
                    checked={tabIndents}
                    onChange={(e) => setTabIndents(e.target.checked)}
                    aria-describedby="policy-tab-hint"
                  />
                  Tab indents
                </label>
                <span className="hidden sm:inline">Ctrl/⌘ + S to save</span>
              </>
            )}
          </span>
        </div>
        <div className="relative flex h-[min(70vh,720px)] min-h-[360px]">
          <div
            ref={gutter}
            aria-hidden
            className="select-none overflow-hidden border-r border-line bg-surface-2/50 py-3 pr-2 text-right font-mono text-[12px] text-faint"
            style={{ lineHeight: `${LINE_H}px`, minWidth: 44 }}
          >
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i} className={cx("pl-2", errorLines.has(i + 1) && "bg-harm/10 font-semibold text-harm", highlight === i + 1 && "bg-saffron/20 font-semibold text-ink")}>
                {i + 1}
              </div>
            ))}
          </div>
          <textarea
            ref={ta}
            value={text}
            readOnly={readOnly}
            aria-readonly={readOnly || undefined}
            aria-describedby={readOnly ? "policy-readonly-note" : "policy-tab-hint"}
            spellCheck={false}
            wrap="off"
            onChange={(e) => setText(e.target.value)}
            onScroll={(e) => {
              if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault(); // never the browser's "save page", even when there is nothing to save
                if (canSave) void save();
                return;
              }
              if (e.key === "Escape") {
                tabEscaped.current = true; // the next Tab leaves the editor
                return;
              }
              const escaped = tabEscaped.current;
              tabEscaped.current = false;
              if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && tabIndents && !readOnly && !escaped) {
                e.preventDefault();
                const el = e.currentTarget;
                const s = el.selectionStart;
                const next = text.slice(0, s) + "  " + text.slice(el.selectionEnd);
                setText(next);
                requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
              }
            }}
            className="scrollbar-thin flex-1 resize-none overflow-auto whitespace-pre bg-transparent px-3 py-3 font-mono text-[12.5px] text-ink outline-none"
            style={{ lineHeight: `${LINE_H}px`, tabSize: 2 }}
            aria-label="Policy YAML"
            placeholder={doc.loading ? "Loading policy…" : ""}
          />
        </div>
      </div>
      {!readOnly && (
        <p id="policy-tab-hint" className="mt-2 text-xs text-faint">
          {tabIndents
            ? "Tab inserts two spaces. Press Esc, then Tab, to move focus out of the editor."
            : "Tab moves focus out of the editor. Turn on “Tab indents” to indent with Tab instead."}
        </p>
      )}
    </div>
  );
}
