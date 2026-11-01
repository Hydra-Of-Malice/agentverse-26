import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw, Save } from "lucide-react";
import { api } from "../api";
import { useApp } from "../store";
import { useAsync } from "../lib/hooks";
import { cx } from "../lib/format";
import { ErrorNote, PageHeader, Spinner } from "../components/ui";

const LINE_H = 20; // px, shared by gutter and textarea

export default function Policy() {
  const { toast } = useApp();
  const doc = useAsync(() => api.policy(), []);
  const [text, setText] = useState("");
  const [orig, setOrig] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (doc.data && !orig) {
      setText(doc.data.yaml);
      setOrig(doc.data.yaml);
    }
  }, [doc.data, orig]);

  const dirty = text !== orig;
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
    setSaving(true);
    try {
      const r = await api.savePolicy(text);
      setErrors(r.errors ?? []);
      if (r.ok) {
        setOrig(text);
        setSavedAt(Date.now());
        toast({ tone: "safe", title: "Policy saved", body: "New rules apply to the next tool call." });
        const fresh = await api.policy();
        doc.setData(fresh);
      }
    } catch (e: any) {
      setErrors([e?.message ?? String(e)]);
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
        eyebrow="Rules"
        title="Policy"
        subtitle="Deterministic rules Kavach enforces outside the model: tool allow/deny, destination allowlists, which data classes may go where, spend limits. Every finding carries an OWASP ASI tag."
        actions={
          <>
            <button className="btn-outline" disabled={!dirty || saving} onClick={() => (setText(orig), setErrors([]))}>
              <RotateCcw className="h-4 w-4" /> Revert
            </button>
            <button className="btn-primary" disabled={!dirty || saving} onClick={save}>
              {saving ? <Spinner /> : <Save className="h-4 w-4" />} Save
            </button>
          </>
        }
      />

      {summary && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="chip border-brand/30 bg-brand-soft px-2 py-1 text-xs text-brand">
            <b className="tabular">{summary.tools}</b> tools
          </span>
          <span className="chip border-brand/30 bg-brand-soft px-2 py-1 text-xs text-brand">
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

      {doc.error && <ErrorNote error={doc.error} onRetry={doc.reload} />}

      {errors.length > 0 && (
        <div className="mb-3 animate-fade-in rounded-xl border border-block/40 bg-block/[0.06] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-block">
            <AlertCircle className="h-4 w-4" /> Not saved: {errors.length} error{errors.length > 1 ? "s" : ""}
          </div>
          <ul className="mt-1.5 space-y-0.5">
            {errors.map((e, i) => {
              const m = e.match(/line\s+(\d+)/i);
              return (
                <li key={i} className="font-mono text-[12.5px] text-block">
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

      <div className={cx("overflow-hidden rounded-xl border bg-surface shadow-card", errors.length ? "border-block/40" : "border-line")}>
        <div className="flex items-center justify-between border-b border-line bg-surface-2/60 px-3 py-1.5 text-xs text-muted">
          <span className="font-mono">policy.yaml</span>
          <span className="flex items-center gap-2">
            {dirty ? (
              <span className="text-approve">● unsaved changes</span>
            ) : savedAt ? (
              <span className="inline-flex items-center gap-1 text-allow">
                <CheckCircle2 className="h-3.5 w-3.5" /> saved
              </span>
            ) : null}
            <span className="hidden sm:inline">Ctrl/⌘ + S to save</span>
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
              <div key={i} className={cx("pl-2", errorLines.has(i + 1) && "bg-block/15 font-semibold text-block")}>
                {i + 1}
              </div>
            ))}
          </div>
          <textarea
            ref={ta}
            value={text}
            spellCheck={false}
            wrap="off"
            onChange={(e) => setText(e.target.value)}
            onScroll={(e) => {
              if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                if (dirty && !saving) void save();
              } else if (e.key === "Tab") {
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
    </div>
  );
}
