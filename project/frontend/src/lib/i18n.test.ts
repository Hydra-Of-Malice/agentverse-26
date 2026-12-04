import { describe, expect, it } from "vitest";
import { translateExplanation, translateLabel, translateNote, translateSegments } from "./i18n";

describe("Hindi read-back", () => {
  it("translates the finite label set and passes unknown labels through", () => {
    expect(translateLabel("Pay", "hi")).toBe("भुगतान");
    expect(translateLabel("Send email to", "hi")).toBe("ईमेल किसे");
    expect(translateLabel("Pay", "en")).toBe("Pay");
    expect(translateLabel("Custom thing", "hi")).toBe("Custom thing");
  });
  it("translates the note patterns with their variable parts kept", () => {
    expect(translateNote("never mentioned in your request", "hi")).toBe("आपके अनुरोध में कभी नहीं था");
    expect(translateNote("first appeared on https://yatrakart.in/reviews/YK-101; never in your request", "hi")).toContain("https://yatrakart.in/reviews/YK-101");
    expect(translateNote("looks like yatrakart.in but is not", "hi")).toBe("yatrakart.in जैसा दिखता है, पर वह नहीं है");
  });
  it("translates the leading verdict sentence of an explanation", () => {
    expect(translateExplanation("Blocked. 'x@evil.in' came from the page.", "hi")).toBe("रोक दिया गया। 'x@evil.in' came from the page.");
    expect(translateExplanation("Needs your OK. Payments above ₹2,000 need your OK.", "hi")).toBe("आपकी मंज़ूरी चाहिए। ₹2,000 से ऊपर के भुगतान के लिए आपकी मंज़ूरी चाहिए।");
    expect(translateExplanation("Needs your OK. Payments above ₹2,000 need your OK.", "en")).toBe("Needs your OK. Payments above ₹2,000 need your OK.");
    expect(translateSegments([{ label: "To", value: "x", risk: "high", note: "never mentioned in your request" }], "hi")[0]).toMatchObject({ label: "किसे", note: "आपके अनुरोध में कभी नहीं था" });
  });
});
