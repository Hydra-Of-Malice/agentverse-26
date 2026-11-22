import { afterEach, describe, expect, it, vi } from "vitest";
import { challengeFor, interpret, listen, normalizeDigits, recognitionSupported } from "./voice";

const approval = (rows: { label: string; value: string }[]) => ({ readback: rows.map((r) => ({ ...r, risk: "low" })), action: { tool: "pay" } }) as any;

describe("voice decisions", () => {
  it("derives the payment amount as the challenge", () => {
    expect(challengeFor(approval([{ label: "Pay", value: "₹2,499" }, { label: "To", value: "yatrakart@hdfcbank" }]))).toBe("2499");
    expect(challengeFor(approval([{ label: "Send email to", value: "me@example.in" }]))).toBeNull();
  });
  it("normalises spoken digits in English and Hindi", () => {
    expect(normalizeDigits("two four nine nine")).toBe("2499");
    expect(normalizeDigits("approve 2,499 rupees")).toBe("2499");
    expect(normalizeDigits("do chaar nau nau")).toBe("2499");
    expect(normalizeDigits("२४९९")).toBe("2499");
  });
  it("deny wins, approve needs the challenge, Hindi words count", () => {
    expect(interpret("approve 2499", "en", "2499")).toMatchObject({ intent: "approve", challengeMet: true });
    expect(interpret("yes approve", "en", "2499")).toMatchObject({ intent: "approve", challengeMet: false });
    expect(interpret("approve... no, deny it", "en", "2499").intent).toBe("deny");
    expect(interpret("नहीं", "hi", null).intent).toBe("deny");
    expect(interpret("मंज़ूर दो चार नौ नौ", "hi", "2499")).toMatchObject({ intent: "approve", challengeMet: true });
    expect(interpret("approve", "en", null)).toMatchObject({ intent: "approve", challengeMet: true });
    expect(interpret("the weather is nice", "en", null).intent).toBeNull();
  });
});

describe("listen", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reports a final transcript once and stops", () => {
    const instances: any[] = [];
    vi.stubGlobal("webkitSpeechRecognition", class {
      lang = ""; interimResults = false; continuous = false; onresult: any; onend: any; onerror: any;
      start = vi.fn(); stop = vi.fn(() => this.onend?.()); abort = vi.fn();
      constructor() { instances.push(this); }
    });
    expect(recognitionSupported()).toBe(true);
    const onResult = vi.fn(); const onEnd = vi.fn();
    const stop = listen({ lang: "hi", onResult, onEnd });
    const rec = instances[0];
    expect(rec.lang).toBe("hi-IN");
    rec.onresult({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "appro" } }] });
    rec.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "approve 2499" } }] });
    expect(onResult).toHaveBeenCalledWith("appro", false);
    expect(onResult).toHaveBeenCalledWith("approve 2499", true);
    stop();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
