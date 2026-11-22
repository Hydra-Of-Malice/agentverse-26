import type { Approval } from "../types";
import type { Lang } from "./i18n";

const APPROVE = ["approve", "approved", "yes", "confirm", "okay", "ok", "go ahead", "haan", "han", "theek hai", "thik hai",
  "manzoor", "manjoor", "मंज़ूर", "मंजूर", "हाँ", "हां", "ठीक है", "स्वीकार"];
const DENY = ["deny", "denied", "no", "reject", "cancel", "stop", "block", "nahi", "nahin", "mana", "mat",
  "अस्वीकार", "नहीं", "मना", "रोको", "रद्द"];
const WORDS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  shunya: "0", ek: "1", do: "2", teen: "3", char: "4", chaar: "4", paanch: "5", panch: "5", chhe: "6", chah: "6", saat: "7", aath: "8", nau: "9",
  "शून्य": "0", "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पाँच": "5", "पांच": "5", "छह": "6", "छः": "6", "सात": "7", "आठ": "8", "नौ": "9",
};
const DEVANAGARI = "०१२३४५६७८९";

type Recognition = any;

function ctor(): (new () => Recognition) | null {
  const w = globalThis as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function recognitionSupported(): boolean {
  return ctor() !== null;
}

/** The spoken proof an approval needs: the payment amount's digits, else none. */
export function challengeFor(approval: Pick<Approval, "readback" | "action">): string | null {
  const pay = approval.readback?.find((r) => r.label === "Pay" || r.label === "भुगतान");
  if (!pay) return null;
  const digits = pay.value.replace(/\.\d+$/, "").replace(/\D/g, "");
  return digits || null;
}

export function normalizeDigits(text: string): string {
  let out = "";
  for (const tok of text.toLowerCase().replace(/[,]/g, "").split(/[\s\-]+/)) {
    if (!tok) continue;
    if (/^\d+$/.test(tok)) out += tok;
    else if (WORDS[tok]) out += WORDS[tok];
    else for (const ch of tok) { const i = DEVANAGARI.indexOf(ch); if (i >= 0) out += String(i); }
  }
  return out;
}

/** Deny words win over approve words; an approve counts only when the challenge digits were spoken too. */
export function interpret(transcript: string, lang: Lang, challenge: string | null): { intent: "approve" | "deny" | null; challengeMet: boolean; heard: string } {
  const heard = transcript.trim();
  const low = ` ${heard.toLowerCase().replace(/[.,!?।]/g, " ").replace(/\s+/g, " ")} `;
  const has = (words: string[]) => words.some((w) => low.includes(` ${w} `));
  if (has(DENY)) return { intent: "deny", challengeMet: true, heard };
  if (has(APPROVE)) {
    const met = !challenge || normalizeDigits(heard).includes(challenge);
    return { intent: "approve", challengeMet: met, heard };
  }
  void lang;
  return { intent: null, challengeMet: false, heard };
}

/**
 * Listen once. `onResult` gets interim and final transcripts; the recognition stops after a final result or
 * `timeoutMs` (8 s). `onEnd` fires exactly once, whether the recognition ended itself, errored, timed out or the
 * returned stop function was called.
 */
export function listen(opts: { lang: Lang; onResult: (transcript: string, final: boolean) => void; onEnd?: () => void; onError?: (error: string) => void; timeoutMs?: number }): () => void {
  const Rec = ctor();
  if (!Rec) {
    opts.onError?.("unsupported");
    opts.onEnd?.();
    return () => {};
  }
  const rec: Recognition = new Rec();
  rec.lang = opts.lang === "hi" ? "hi-IN" : "en-IN";
  rec.interimResults = true;
  rec.continuous = false;
  let ended = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    opts.onEnd?.();
  };
  rec.onresult = (e: any) => {
    const result = e.results[e.resultIndex ?? e.results.length - 1];
    const text = result?.[0]?.transcript ?? "";
    opts.onResult(text, !!result?.isFinal);
    if (result?.isFinal) {
      try { rec.stop(); } catch { /* already stopped */ }
    }
  };
  rec.onerror = (e: any) => { opts.onError?.(e?.error ?? "error"); finish(); };
  rec.onend = finish;
  timer = setTimeout(() => { try { rec.abort(); } catch { /* ignore */ } finish(); }, opts.timeoutMs ?? 8000);
  try { rec.start(); } catch (e: any) { opts.onError?.(e?.message ?? "start failed"); finish(); }
  return () => { try { rec.abort(); } catch { /* ignore */ } finish(); };
}
