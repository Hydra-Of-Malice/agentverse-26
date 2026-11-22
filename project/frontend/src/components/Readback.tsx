import { AlertTriangle, Info } from "lucide-react";
import type { ReadbackSegment } from "../types";
import { cx } from "../lib/format";
import { t, type Lang } from "../lib/i18n";
import { Highlighted } from "./ui";

const RISK_STYLE: Record<ReadbackSegment["risk"], { row: string; note: string; value: string }> = {
  high: { row: "border-l-block bg-block/[0.06]", note: "text-block", value: "text-ink" },
  medium: { row: "border-l-approve bg-approve/[0.06]", note: "text-approve", value: "text-ink" },
  low: { row: "border-l-transparent", note: "text-muted", value: "text-ink" },
};

function isTechnical(v: string) {
  return /⟦|:\/\/|sha256:|^\{|^\[|[\w.-]+@[\w-]+/.test(v);
}

/**
 * Deterministic read-back: label → value rows, high-risk rows highlighted with their note. Pass segments already
 * translated (see `translateSegments`) with `lang="hi"`: labels and notes then use the Devanagari face; values keep
 * their own typography.
 */
export function ReadbackList({ segments, size = "lg", lang = "en" }: { segments: ReadbackSegment[]; size?: "lg" | "sm"; lang?: Lang }) {
  const deva = lang === "hi" ? "font-deva" : "";
  if (!segments?.length) return <div className={cx("text-sm text-muted", deva)}>{t("no_readback", lang)}</div>;
  return (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
      {segments.map((s, i) => {
        const st = RISK_STYLE[s.risk] ?? RISK_STYLE.low;
        return (
          <div
            key={i}
            className={cx(
              "border-l-4 sm:grid sm:items-baseline sm:gap-4",
              st.row,
              size === "lg" ? "px-4 py-3 sm:grid-cols-[minmax(120px,170px)_1fr] sm:py-3.5" : "px-3 py-2 sm:grid-cols-[minmax(100px,140px)_1fr]",
            )}
          >
            <div className={cx("font-medium text-muted", deva, size === "lg" ? "text-[13px]" : "text-xs")}>{s.label}</div>
            <div className="min-w-0">
              <div
                className={cx(
                  "break-words",
                  st.value,
                  isTechnical(s.value) ? "font-mono" : "",
                  size === "lg" ? (isTechnical(s.value) ? "text-[16px] sm:text-[17px]" : "text-[17px] sm:text-lg") : "text-sm",
                  s.risk === "high" ? "font-semibold" : "font-medium",
                )}
              >
                <Highlighted text={s.value} />
              </div>
              {s.note && (
                <div className={cx("mt-1 flex items-start gap-1.5 font-medium", st.note, size === "lg" ? "text-[13px]" : "text-xs")}>
                  {s.risk === "low" ? <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  <span className={deva}>{s.note}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
