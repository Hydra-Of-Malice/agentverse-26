import type { ReadbackSegment } from "../types";
import { t, translateExplanation, translateSegments, type Lang } from "./i18n";

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

const SPEECH_LANG: Record<Lang, string> = { en: "en-IN", hi: "hi-IN" };

function pickVoice(lang: Lang = "en"): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const by = (re: RegExp) => voices.find((v) => re.test(v.lang.replace("_", "-")));
  if (lang === "hi") return by(/^hi-IN/i) ?? by(/^hi/i) ?? by(/^en-IN/i) ?? by(/^en/i) ?? voices[0] ?? null;
  return by(/^en-IN/i) ?? by(/^hi-IN/i) ?? by(/^en-GB/i) ?? by(/^en/i) ?? voices[0] ?? null;
}

/** Make values pronounceable: handles, masks, rupee amounts, emails. */
export function spoken(value: string, lang: Lang = "en"): string {
  const hi = lang === "hi";
  return value
    .replace(/⟦([A-Z]+)_(\d+)⟧/g, (_, k: string) => {
      const kind = k.toLowerCase() === "pan" ? "PAN" : k.toLowerCase();
      return hi ? `${kind} प्लेसहोल्डर` : `${kind} placeholder`;
    })
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, hi ? "$1 रुपये" : "$1 rupees")
    .replace(/•+\s*(\d+)/g, hi ? " अंत में $1" : " ending $1")
    .replace(/•+/g, hi ? " छुपा हुआ " : " hidden ")
    .replace(/@/g, hi ? " एट " : " at ")
    .replace(/https?:\/\//g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The spoken read-back. `voice` says whether the listener can answer by speaking (recognition supported), which
 * picks the closing line; the rows and the verdict sentence are translated when `lang` is Hindi.
 */
export function readbackScript(segments: ReadbackSegment[], explanation?: string, lang: Lang = "en", voice = true): string {
  const hi = lang === "hi";
  const dot = hi ? "।" : ".";
  const lines = [`${t("needs_ok", lang)}${dot}`];
  for (const s of translateSegments(segments, lang)) {
    let l = `${s.label}: ${spoken(s.value, lang)}${dot}`;
    if (s.note && s.risk !== "low") {
      const tag = s.risk === "high" ? (hi ? "चेतावनी" : "Warning") : hi ? "ध्यान दें" : "Note";
      l += ` ${tag}: ${s.note}${dot}`;
    }
    lines.push(l);
  }
  if (explanation) lines.push(translateExplanation(explanation, lang));
  lines.push(t(voice ? "approve_or_deny_voice" : "approve_or_deny", lang));
  return lines.join(" ");
}

/**
 * Speak `text`, calling `onEnd` once when it finishes or fails. The returned stop function cancels everything,
 * including a start that is still waiting for the voice list (voiceschanged / fallback timer), and suppresses
 * `onEnd`, so nothing is spoken or reported after Stop or unmount. `lang` picks the voice (hi-IN for Hindi).
 */
export function speak(text: string, onEnd?: () => void, lang: Lang = "en"): () => void {
  if (!speechSupported()) {
    onEnd?.();
    return () => {};
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  let stopped = false;
  let ended = false;
  const finish = () => {
    if (stopped || ended) return;
    ended = true;
    onEnd?.();
  };
  let started = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const start = () => {
    if (started || stopped) return;
    started = true;
    clearTimeout(timer);
    synth.removeEventListener("voiceschanged", start);
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else u.lang = SPEECH_LANG[lang];
    u.rate = 0.95;
    u.onend = finish;
    u.onerror = finish;
    synth.speak(u);
  };
  if (synth.getVoices().length) start();
  else {
    synth.addEventListener("voiceschanged", start);
    timer = setTimeout(start, 400);
  }
  return () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    synth.removeEventListener("voiceschanged", start);
    if (started) synth.cancel();
  };
}
