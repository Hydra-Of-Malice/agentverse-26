/** Client-side version of the vault idea: find Indian-format secrets and swap them for handles like ⟦PAN_1⟧. */

export type Kind = "CARD" | "AADHAAR" | "PAN" | "PHONE" | "EMAIL";

export interface Found {
  kind: Kind;
  value: string;
  handle: string;
  start: number;
  end: number;
}

function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

// Order matters: a 16-digit card would otherwise also match as Aadhaar or phone fragments.
const DETECTORS: { kind: Kind; re: RegExp; valid?: (m: string) => boolean }[] = [
  { kind: "CARD", re: /\b(?:\d[ -]?){12,18}\d\b/g, valid: (m) => luhn(m.replace(/\D/g, "")) && m.replace(/\D/g, "").length >= 13 },
  { kind: "AADHAAR", re: /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g },
  { kind: "PAN", re: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { kind: "PHONE", re: /(?:\+91[ -]?)?\b[6-9]\d{4}[ -]?\d{5}\b/g },
  { kind: "EMAIL", re: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g },
];

export function detect(text: string): Found[] {
  const found: Found[] = [];
  const taken = (s: number, e: number) => found.some((f) => s < f.end && e > f.start);
  const counters = new Map<Kind, Map<string, number>>();
  for (const { kind, re, valid } of DETECTORS) {
    for (const m of text.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (taken(start, end) || (valid && !valid(m[0]))) continue;
      const seen = counters.get(kind) ?? new Map<string, number>();
      counters.set(kind, seen);
      const key = m[0].replace(/[\s-]/g, "");
      if (!seen.has(key)) seen.set(key, seen.size + 1);
      found.push({ kind, value: m[0], handle: `⟦${kind}_${seen.get(key)}⟧`, start, end });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Text split into plain runs and secrets, for rendering. */
export function segments(text: string, found: Found[]) {
  const out: ({ type: "text"; text: string } | { type: "secret"; found: Found })[] = [];
  let at = 0;
  for (const f of found) {
    if (f.start > at) out.push({ type: "text", text: text.slice(at, f.start) });
    out.push({ type: "secret", found: f });
    at = f.end;
  }
  if (at < text.length) out.push({ type: "text", text: text.slice(at) });
  return out;
}
