import type { ReadbackSegment } from "../types";

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const by = (re: RegExp) => voices.find((v) => re.test(v.lang.replace("_", "-")));
  return by(/^en-IN/i) ?? by(/^hi-IN/i) ?? by(/^en-GB/i) ?? by(/^en/i) ?? voices[0] ?? null;
}

/** Make values pronounceable: handles, masks, rupee amounts, emails. */
export function spoken(value: string): string {
  return value
    .replace(/⟦([A-Z]+)_(\d+)⟧/g, (_, k: string) => `${k.toLowerCase() === "pan" ? "PAN" : k.toLowerCase()} placeholder`)
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, "$1 rupees")
    .replace(/•+\s*(\d+)/g, " ending $1")
    .replace(/•+/g, " hidden ")
    .replace(/@/g, " at ")
    .replace(/https?:\/\//g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function readbackScript(segments: ReadbackSegment[], explanation?: string): string {
  const lines = ["Kavach needs your approval."];
  for (const s of segments) {
    let l = `${s.label}: ${spoken(s.value)}.`;
    if (s.note && s.risk !== "low") l += ` ${s.risk === "high" ? "Warning" : "Note"}: ${s.note}.`;
    lines.push(l);
  }
  if (explanation) lines.push(explanation);
  lines.push("Approve or deny on screen.");
  return lines.join(" ");
}

/**
 * Speak `text`, calling `onEnd` once when it finishes or fails. The returned stop function cancels everything,
 * including a start that is still waiting for the voice list (voiceschanged / fallback timer), and suppresses
 * `onEnd`, so nothing is spoken or reported after Stop or unmount.
 */
export function speak(text: string, onEnd?: () => void): () => void {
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
    const v = pickVoice();
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else u.lang = "en-IN";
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
