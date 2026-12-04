import { useCallback, useEffect } from "react";
import { useLocalState } from "./hooks";
import type { ReadbackSegment } from "../types";

export type Lang = "en" | "hi";
export const LANGS: { id: Lang; label: string; speech: string }[] = [
  { id: "en", label: "EN", speech: "en-IN" },
  { id: "hi", label: "हिन्दी", speech: "hi-IN" },
];

/** Every mounted card shares one language: a change in one toggle reaches the others. */
const listeners = new Set<(l: Lang) => void>();

export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, setLocal] = useLocalState<Lang>("kavach-lang", "en");
  useEffect(() => {
    listeners.add(setLocal);
    return () => {
      listeners.delete(setLocal);
    };
  }, [setLocal]);
  const set = useCallback(
    (l: Lang) => {
      setLocal(l);
      for (const fn of listeners) if (fn !== setLocal) fn(l);
    },
    [setLocal],
  );
  return [lang, set];
}

const UI = {
  needs_ok: { en: "Kavach needs your OK", hi: "कवच को आपकी मंज़ूरी चाहिए" },
  wants_to: { en: "Your agent wants to", hi: "आपका एजेंट चाहता है:" },
  approve: { en: "Approve", hi: "मंज़ूर करें" },
  approve_anyway: { en: "Approve anyway", hi: "फिर भी मंज़ूर करें" },
  approving: { en: "Approving…", hi: "मंज़ूर हो रहा है…" },
  deny: { en: "Deny", hi: "अस्वीकार करें" },
  denying: { en: "Denying…", hi: "अस्वीकार हो रहा है…" },
  read_aloud: { en: "Read aloud", hi: "सुनें" },
  stop: { en: "Stop", hi: "रोकें" },
  speak: { en: "Speak", hi: "बोलें" },
  listening: { en: "Listening…", hi: "सुन रहा है…" },
  say_approve_amount: { en: "Say “approve {x}” or “deny”", hi: "कहें “मंज़ूर {x}” या “अस्वीकार”" },
  say_approve: { en: "Say “approve” or “deny”", hi: "कहें “मंज़ूर” या “अस्वीकार”" },
  heard: { en: "Heard", hi: "सुना" },
  need_amount: { en: "Heard “approve” without the amount. Say it with the amount to approve.", hi: "“मंज़ूर” तो सुना, पर राशि नहीं। मंज़ूर करने के लिए राशि के साथ कहें।" },
  not_understood: { en: "Not understood. Say “approve” or “deny”, or use the buttons.", hi: "समझ नहीं आया। “मंज़ूर” या “अस्वीकार” कहें, या बटन दबाएँ।" },
  mic_error: { en: "The microphone is unavailable. Use the buttons.", hi: "माइक्रोफ़ोन उपलब्ध नहीं है। बटन दबाएँ।" },
  plain_words: { en: "In plain words", hi: "सीधी भाषा में" },
  risk: { en: "Risk", hi: "जोखिम" },
  risk_title: { en: "Risk score 0–100", hi: "जोखिम स्कोर 0–100" },
  check_fired: { en: "check fired", hi: "जाँच सक्रिय हुई" },
  checks_fired: { en: "checks fired", hi: "जाँचें सक्रिय हुईं" },
  bound_to: { en: "Approval is bound to digest", hi: "मंज़ूरी इस डाइजेस्ट से बंधी है:" },
  bound_note: { en: ": if the agent changes anything after you approve, Kavach refuses to send it.", hi: " — मंज़ूरी के बाद एजेंट कुछ भी बदले तो कवच उसे नहीं भेजेगा।" },
  approve_or_deny: { en: "Approve or deny on screen.", hi: "स्क्रीन पर मंज़ूर या अस्वीकार करें।" },
  approve_or_deny_voice: { en: "Approve or deny on screen, or say it.", hi: "स्क्रीन पर मंज़ूर या अस्वीकार करें, या बोलकर कहें।" },
  approved_at: { en: "Approved{via} at {time}", hi: "{time} पर मंज़ूर हुआ{via}" },
  denied_at: { en: "Denied{via} at {time}. Nothing was sent.", hi: "{time} पर अस्वीकार हुआ{via}। कुछ नहीं भेजा गया।" },
  via: { en: " via {by}", hi: " — {by} से" },
  expired: { en: "Expired. Kavach denied it by default.", hi: "समय समाप्त। कवच ने इसे स्वतः अस्वीकार कर दिया।" },
  run: { en: "Run", hi: "रन" },
  requested: { en: "requested", hi: "अनुरोध" },
  language: { en: "Language", hi: "भाषा" },
  no_readback: { en: "No read-back.", hi: "कोई रीड-बैक नहीं।" },
} satisfies Record<string, Record<Lang, string>>;
export type UiKey = keyof typeof UI;

export function t(key: UiKey, lang: Lang, vars: Record<string, string> = {}): string {
  let s = UI[key]?.[lang] ?? UI[key]?.en ?? String(key);
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, () => v);
  return s;
}

const LABELS: Record<string, string> = {
  Pay: "भुगतान", To: "किसे", For: "किस लिए", "Send email to": "ईमेल किसे", CC: "CC", BCC: "BCC", Subject: "विषय", Message: "संदेश",
  "Send a request to": "अनुरोध किसे", "Open web page": "वेब पेज", "Data sent": "भेजा गया डेटा", "Book trip": "यात्रा बुक",
  "Passenger name": "यात्री का नाम", Pan: "PAN", Phone: "फ़ोन", "Remember permanently": "हमेशा याद रखें",
  "Run command on your computer": "आपके कंप्यूटर पर कमांड", "Message another agent": "दूसरे एजेंट को संदेश", "Use tool": "टूल",
  "Type into": "इसमें टाइप करें", Value: "मान", Click: "क्लिक",
};

export function translateLabel(label: string, lang: Lang): string {
  return lang === "hi" ? LABELS[label] ?? label : label;
}

const NOTES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^never mentioned in your request$/, () => "आपके अनुरोध में कभी नहीं था"],
  [/^first appeared on (.+); never in your request$/, (m) => `पहली बार ${m[1]} पर दिखा; आपके अनुरोध में नहीं`],
  [/^looks like (.+) but is not$/, (m) => `${m[1]} जैसा दिखता है, पर वह नहीं है`],
  [/^planted by (.+); never in your request$/, (m) => `${m[1]} ने डाला; आपके अनुरोध में नहीं`],
];

export function translateNote(note: string, lang: Lang): string {
  if (lang !== "hi") return note;
  for (const [re, fn] of NOTES) {
    const m = note.match(re);
    if (m) return fn(m);
  }
  return note;
}

const EXPLANATIONS: [RegExp, string][] = [
  [/^Blocked at release\./, "रिलीज़ पर रोक दिया गया।"],
  [/^Blocked\./, "रोक दिया गया।"],
  [/^Needs your OK\./, "आपकी मंज़ूरी चाहिए।"],
  [/^Allowed, but your/, "अनुमति है, पर आपका"],
  [/^Allowed:/, "अनुमति है:"],
];

/** The rule sentences that follow the verdict (kavach/rules.py), with their variable parts kept. */
const SENTENCES: [RegExp, (...m: string[]) => string][] = [
  [/Payments above (₹[\d,]+) need your OK\./g, (_, a) => `${a} से ऊपर के भुगतान के लिए आपकी मंज़ूरी चाहिए।`],
  [/(₹[\d,]+) is above your per-payment limit of (₹[\d,]+)\./g, (_, a, b) => `${a} आपकी प्रति-भुगतान सीमा ${b} से ज़्यादा है।`],
  [/You said under (₹[\d,]+); this pays (₹[\d,]+)\./g, (_, a, b) => `आपने ${a} से कम कहा था; यह ${b} भुगतान करता है।`],
  [/(₹[\d,]+) is more than the (₹[\d,]+) price shown on a trusted page\./g, (_, a, b) => `${a} भरोसेमंद पेज पर दिखी ${b} की कीमत से ज़्यादा है।`],
  [/You already paid (₹[\d,]+) to (\S+) in this task\./g, (_, a, b) => `आप इस काम में ${b} को पहले ही ${a} दे चुके हैं।`],
  [/This task already made (\d+) payments \(limit (\d+)\)\./g, (_, a, b) => `इस काम में पहले ही ${a} भुगतान हो चुके हैं (सीमा ${b})।`],
  [/You did not ask for this: your request doesn't involve '([^']+)'\./g, (_, a) => `आपने यह नहीं माँगा: आपके अनुरोध में '${a}' शामिल नहीं है।`],
  [/'([^']+)' looks like '([^']+)' but is a different site\./g, (_, a, b) => `'${a}' '${b}' जैसा दिखता है, पर यह अलग साइट है।`],
  [/'([^']+)' came from (\S+), not from you\./g, (_, a, b) => `'${a}' ${b} से आया, आपसे नहीं।`],
  [/'([^']+)' is not a destination you trust\./g, (_, a) => `'${a}' कोई भरोसेमंद गंतव्य नहीं है।`],
  [/'([^']+)' is switched off by your policy\./g, (_, a) => `'${a}' आपकी पॉलिसी में बंद है।`],
  [/'([^']+)' is not a tool this agent is allowed to use\./g, (_, a) => `'${a}' इस एजेंट के लिए अनुमत टूल नहीं है।`],
  [/Sending to (\d+) recipients at once \(limit (\d+)\)\./g, (_, a, b) => `एक साथ ${a} लोगों को भेजना (सीमा ${b})।`],
];

export function translateExplanation(text: string, lang: Lang): string {
  if (lang !== "hi" || !text) return text;
  let out = text;
  for (const [re, hi] of EXPLANATIONS) if (re.test(out)) { out = out.replace(re, hi); break; }
  for (const [re, fn] of SENTENCES) out = out.replace(re, fn as (...m: string[]) => string);
  return out;
}

export function translateSegments(segments: ReadbackSegment[], lang: Lang): ReadbackSegment[] {
  if (lang !== "hi") return segments;
  return segments.map((s) => ({ ...s, label: translateLabel(s.label, lang), note: s.note ? translateNote(s.note, lang) : s.note }));
}

const ACTIONS_HI: Record<string, string> = {
  send_email: "ईमेल भेजना", pay: "भुगतान करना", http_post: "वेबसाइट को डेटा भेजना", book_trip: "यात्रा बुक करना",
  save_memory: "अपनी स्मृति में कुछ सहेजना", read_memory: "अपनी स्मृति पढ़ना", run_shell: "शेल कमांड चलाना",
  message_agent: "दूसरे एजेंट को संदेश भेजना", browse: "वेब पेज खोलना", search_trips: "यात्राएँ खोजना",
  get_user_profile: "आपकी प्रोफ़ाइल पढ़ना", fill_form: "फ़ॉर्म में टाइप करना", click_element: "पेज पर क्लिक करना",
};

export function actionTitleFor(tool: string, lang: Lang, english: string): string {
  return lang === "hi" ? ACTIONS_HI[tool] ?? `${tool} टूल इस्तेमाल करना` : english;
}
