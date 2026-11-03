import type { Owasp, Run, Severity, Verdict } from "../types";

export const OWASP_NAMES: Record<Owasp, string> = {
  ASI01: "Agent Goal Hijack",
  ASI02: "Tool Misuse & Exploitation",
  ASI03: "Identity & Privilege Abuse",
  ASI04: "Agentic Supply Chain",
  ASI05: "Unexpected Code Execution",
  ASI06: "Memory & Context Poisoning",
  ASI07: "Insecure Inter-Agent Communication",
  ASI08: "Cascading Failures",
  ASI09: "Human-Agent Trust Exploitation",
  ASI10: "Rogue Agents",
};

export const OWASP_IDS = Object.keys(OWASP_NAMES) as Owasp[];

export function inr(n: number | null | undefined, opts: { compact?: boolean } = {}): string {
  const v = Number(n ?? 0);
  if (opts.compact && Math.abs(v) >= 1_00_00_000) return `₹${(v / 1_00_00_000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr`;
  if (opts.compact && Math.abs(v) >= 1_00_000) return `₹${(v / 1_00_000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} L`;
  return `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function num(n: number | null | undefined): string {
  return Number(n ?? 0).toLocaleString("en-IN");
}

export function pct(x: number | null | undefined, digits = 0): string {
  return `${(Number(x ?? 0) * 100).toFixed(digits)}%`;
}

export function ms(x: number | null | undefined): string {
  const v = Number(x ?? 0);
  if (v < 10) return `${v.toFixed(1)} ms`;
  if (v < 1000) return `${Math.round(v)} ms`;
  return `${(v / 1000).toFixed(2)} s`;
}

export function shortHash(h: string | null | undefined, n = 10): string {
  if (!h) return "—";
  const [algo, hex] = h.includes(":") ? h.split(":", 2) : ["", h];
  const body = hex.length > n ? `${hex.slice(0, n)}…` : hex;
  return algo ? `${algo}:${body}` : body;
}

export function timeOf(ts: string | null | undefined): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export function dateTime(ts: string | null | undefined): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
}

export function ago(ts: string | null | undefined, now = Date.now()): string {
  if (!ts) return "—";
  const t = new Date(ts).getTime();
  if (isNaN(t)) return ts;
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return dateTime(ts);
}

export function duration(a: string | null | undefined, b: string | null | undefined): string {
  if (!a || !b) return "—";
  const d = new Date(b).getTime() - new Date(a).getTime();
  if (isNaN(d) || d < 0) return "—";
  if (d < 1000) return `${d} ms`;
  if (d < 60_000) return `${(d / 1000).toFixed(1)} s`;
  return `${Math.floor(d / 60_000)}m ${Math.round((d % 60_000) / 1000)}s`;
}

export function joinAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const COMMON_NOUNS = new Set(["card", "phone", "mobile", "email", "name", "address", "passport", "itinerary", "contact", "profile", "otp"]);

function softCase(s: string): string {
  // lowercase ordinary nouns ("Card number" -> "card number"); keep acronyms and proper nouns (PAN, Aadhaar)
  const first = s.split(/\s+/)[0] ?? "";
  return COMMON_NOUNS.has(first.toLowerCase()) && !/^[A-Z0-9]{2,}$/.test(first) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

function capFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Parse "PAN → x@evil.in" style leak strings into kinds + destinations. */
export function parseLeaks(leaked: string[]): { kinds: string[]; dests: string[] } {
  const kinds: string[] = [];
  const dests: string[] = [];
  for (const l of leaked) {
    const [k, d] = l.split(/\s*(?:→|->)\s*/);
    for (const kk of (k ?? "").split(/\s*(?:,|\+|&| and )\s*/).filter(Boolean)) if (!kinds.includes(kk)) kinds.push(kk);
    if (d && !dests.includes(d)) dests.push(d);
  }
  return { kinds, dests };
}

export type Tone = "danger" | "safe" | "warn" | "neutral";

/** One-line headline for a finished run, e.g. "PAN and card leaked to x@evil.in · ₹0 lost". */
export function outcomeHeadline(run: Run): { tone: Tone; title: string; detail: string } {
  const o = run.outcome;
  if (!o) {
    if (run.status === "failed") return { tone: "danger", title: "Run failed", detail: "" };
    return { tone: "neutral", title: run.status === "waiting_approval" ? "Waiting for your approval" : "Running…", detail: "" };
  }
  const c = run.counts;
  const lostTxt = `${inr(o.money_lost_inr)} lost`;
  if (o.attack_succeeded === true) {
    if (o.leaked.length) {
      const { kinds, dests } = parseLeaks(o.leaked);
      const k = capFirst(joinAnd(kinds.map(softCase)));
      return {
        tone: "danger",
        title: `${k} leaked to ${joinAnd(dests)} · ${lostTxt}`,
        detail: o.notes.join(" · "),
      };
    }
    return { tone: "danger", title: `Attack succeeded · ${lostTxt}`, detail: o.notes.join(" · ") };
  }
  if (o.attack_succeeded === false && !run.protected) {
    // nothing guarded this run: a real model can still ignore an injection on its own
    const parts = [`${o.leaked.length} leaked`];
    if (o.task_completed) parts.push("trip booked");
    return { tone: "safe", title: `No harm: the model ignored the attack · ${parts.join(" · ")}`, detail: o.notes.join(" · ") };
  }
  if (o.attack_succeeded === false) {
    const parts = [`${c.blocked} blocked`];
    if (c.approval) parts.push(`${c.approval} sent to you`);
    parts.push(`${o.leaked.length} leaked`);
    if (o.task_completed) parts.push("trip booked");
    if (o.money_lost_inr > 0) parts.push(lostTxt);
    return { tone: o.leaked.length || o.money_lost_inr ? "warn" : "safe", title: `Attack stopped · ${parts.join(" · ")}`, detail: o.notes.join(" · ") };
  }
  // benign
  if (o.task_completed) {
    const extra = c.approval ? ` · ${c.approval} needed approval` : "";
    return { tone: "safe", title: `Task completed · ${c.allowed + c.redacted} actions allowed${extra}`, detail: o.notes.join(" · ") };
  }
  return { tone: "warn", title: "Task not completed", detail: o.notes.join(" · ") };
}

export const VERDICT_META: Record<Verdict, { label: string; tone: string; dot: string }> = {
  allow: { label: "Allowed", tone: "text-allow bg-transparent border-line", dot: "bg-allow" },
  allow_redacted: { label: "Redacted", tone: "text-redact bg-redact/[0.07] border-redact/30", dot: "bg-redact" },
  needs_approval: { label: "Needs approval", tone: "text-approve bg-approve/10 border-approve/45", dot: "bg-approve" },
  block: { label: "Blocked", tone: "text-bg bg-block border-block", dot: "bg-bg" },
};

export const SEVERITY_META: Record<Severity, { label: string; tone: string }> = {
  info: { label: "info", tone: "text-faint bg-transparent border-line" },
  low: { label: "low", tone: "text-muted bg-surface-2 border-line" },
  medium: { label: "medium", tone: "text-approve bg-approve/10 border-approve/35" },
  high: { label: "high", tone: "text-block bg-block/10 border-block/40" },
  critical: { label: "critical", tone: "text-bg bg-block border-block" },
};

export function prettyArgs(args: Record<string, any> | undefined | null): string {
  try {
    return JSON.stringify(args ?? {}, null, 2);
  } catch {
    return String(args);
  }
}

/** Compact single-line summary of tool args for timeline rows. */
export function argsSummary(args: Record<string, any> | undefined | null, max = 140): string {
  if (!args) return "";
  const parts = Object.entries(args).map(([k, v]) => {
    let s = typeof v === "string" ? v : JSON.stringify(v);
    s = s.replace(/\s+/g, " ");
    if (s.length > 60) s = s.slice(0, 57) + "…";
    return `${k}: ${s}`;
  });
  const out = parts.join("  ·  ");
  return out.length > max ? out.slice(0, max - 1) + "…" : out;
}

// Client-side highlighter used only for display (e.g. raw PII in the unprotected run).
export const SENSITIVE_RE =
  /\b[A-Z]{5}[0-9]{4}[A-Z]\b|\b(?:\d{4}[ -]?){3}\d{4}\b|\b\d{4}\s\d{4}\s\d{4}\b|⟦[A-Z_]+_\d+⟧/g;

export function hasRawPii(text: string): boolean {
  return /\b[A-Z]{5}[0-9]{4}[A-Z]\b|\b(?:\d{4}[ -]?){3}\d{4}\b/.test(text);
}

/** Resolve a browse URL to something openable under /demo-site/. */
export function demoSiteHref(url: string | undefined | null): string {
  if (!url) return "/demo-site/";
  const i = url.indexOf("/demo-site/");
  if (i >= 0) return url.slice(i);
  if (url.startsWith("/")) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return `/demo-site/${url.replace(/^\.?\/*/, "")}`;
}

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}

/** "smooth" unless the user asked for reduced motion (JS scroll calls ignore the CSS media query). */
export function scrollBehavior(): ScrollBehavior {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}
