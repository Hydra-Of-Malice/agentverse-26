import { afterEach, describe, expect, it, vi } from "vitest";
import { speak } from "./speech";

/** A fake speechSynthesis whose voice list starts empty, like Chrome before `voiceschanged`. */
function fakeSynth() {
  const listeners = new Set<() => void>();
  const synth = {
    spoken: [] as string[],
    voices: [] as unknown[],
    getVoices: () => synth.voices,
    speak: vi.fn((u: { text: string }) => synth.spoken.push(u.text)),
    cancel: vi.fn(),
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    fireVoices: () => {
      synth.voices = [{ lang: "en-IN" }];
      for (const l of [...listeners]) l();
    },
    listeners,
  };
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      voice: unknown;
      lang = "";
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    },
  );
  return synth;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("speak", () => {
  it("never starts after stop while it was still waiting for voices", () => {
    vi.useFakeTimers();
    const synth = fakeSynth();
    const onEnd = vi.fn();
    const stop = speak("hello", onEnd);
    stop();
    synth.fireVoices();
    vi.advanceTimersByTime(1000);
    expect(synth.spoken).toEqual([]);
    expect(synth.listeners.size).toBe(0);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("starts once (voiceschanged or the fallback timer, whichever is first)", () => {
    vi.useFakeTimers();
    const synth = fakeSynth();
    speak("hello");
    synth.fireVoices();
    vi.advanceTimersByTime(1000);
    expect(synth.spoken).toEqual(["hello"]);
  });

  it("does not report the end of an utterance that was stopped", () => {
    const synth = fakeSynth();
    synth.voices = [{ lang: "en-IN" }];
    const onEnd = vi.fn();
    const stop = speak("hello", onEnd);
    const u = synth.speak.mock.calls[0][0] as unknown as { onerror: () => void };
    stop();
    u.onerror(); // browsers fire "interrupted" after cancel()
    expect(synth.cancel).toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });
});
