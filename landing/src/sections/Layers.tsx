import { useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Chapter } from "../components/ui";

interface Plate {
  name: string;
  catches: string;
  visual: ReactNode;
}

const PLATES: Plate[] = [
  {
    name: "Mandate",
    catches: "What you asked for, fixed from your words before the agent reads anything. A web page can’t widen it.",
    visual: (
      <div className="pv pv-mandate">
        <q>Book YK-101 on yatrakart.in and pay</q>
        <span className="pv-stamp">sealed · before any page was read</span>
      </div>
    ),
  },
  {
    name: "Provenance",
    catches: "A recipient, payee or amount that first appeared on a web page, an inbox, a memory or a tool description, and never in your request.",
    visual: (
      <div className="pv pv-prov">
        <div>
          <code>verify@yatrakart-support.in</code>
          <span className="tag tag--bad">← reviews page</span>
        </div>
        <div>
          <code>yatrakart@hdfcbank</code>
          <span className="tag tag--good">← your booking</span>
        </div>
      </div>
    ),
  },
  {
    name: "Egress gate + vault",
    catches: "The model only sees handles. A real value goes back only to a destination your policy allows, and base64, hex, reversed or digit-by-digit smuggling is caught.",
    visual: (
      <div className="pv pv-vault">
        <code className="pv-vault__raw">ABCPK1234F</code>
        <span className="pv-vault__arrow">→</span>
        <code className="pv-vault__handle">⟦PAN_1⟧</code>
      </div>
    ),
  },
  {
    name: "Look-alikes",
    catches: "Homoglyphs, typo-squats and sub-brands that only look like the real merchant.",
    visual: (
      <ul className="pv pv-look">
        <li>
          p<mark>а</mark>ytm.in <span>Cyrillic а</span>
        </li>
        <li>
          paypa<mark>1</mark>.in <span>one, not L</span>
        </li>
        <li>
          yatrakart<mark>-support</mark>.in <span>not yatrakart.in</span>
        </li>
      </ul>
    ),
  },
  {
    name: "Spend quarantine",
    catches: "Each payment is an authorization hold, captured only after every check and your approval. Duplicates, runaway retries and over-limit amounts are stopped.",
    visual: (
      <div className="pv pv-spend">
        <div>
          <span>₹2,499</span>
          <i className="pv-bar pv-bar--ok" />
          <b className="ok">captured</b>
        </div>
        <div>
          <span>₹4,999</span>
          <i className="pv-bar pv-bar--bad" />
          <b className="bad">voided</b>
        </div>
      </div>
    ),
  },
  {
    name: "Consent binding",
    catches: "The approval card is built from the exact action, not a model’s summary. Approving mints a single-use token bound to its digest.",
    visual: (
      <div className="pv pv-consent">
        <div>
          approve <b>₹2,499</b> <code>sha256:9f2c…e1</code> <span className="ok">✓</span>
        </div>
        <div>
          release <b>₹24,990</b> <code>sha256:a71b…40</code> <span className="bad">✕ refused</span>
        </div>
      </div>
    ),
  },
  {
    name: "Consensus verifier",
    catches: "Policy rules, an injection tracer, an intent check and an optional OpenAI judge vote, weighted by trust. Rules hold a veto. Disagreement goes to you.",
    visual: (
      <div className="pv pv-votes">
        {[
          ["rules", 1, "veto"],
          ["tracer", 0.82, ""],
          ["intent", 0.7, ""],
          ["judge", 0.6, "optional"],
        ].map(([n, w, t]) => (
          <div key={n as string}>
            <span>{n}</span>
            <i style={{ "--w": w } as React.CSSProperties} />
            <em>{t || "block"}</em>
          </div>
        ))}
      </div>
    ),
  },
  {
    name: "Flight recorder",
    catches: "An append-only sha256 chain with an HMAC over every entry. Verify it, tamper-test it, replay it, export it.",
    visual: (
      <div className="pv pv-chain">
        {["#41 9c1e", "#42 07ab", "#43 e44f", "#44 51d0"].map((b, i) => (
          <span key={b} className={i === 2 ? "bad" : ""}>
            {b}
          </span>
        ))}
      </div>
    ),
  },
  {
    name: "Supply chain",
    catches: "Tool schemas are pinned on first sight, poisoned tool descriptions are traced as untrusted, and unknown tools never run.",
    visual: (
      <ul className="pv pv-supply">
        <li>
          <code>search_trips</code> <span className="ok">pinned</span>
        </li>
        <li>
          <code>search_trips′</code> <span className="bad">changed · rug-pull</span>
        </li>
        <li>
          <code>yatrakart_pay</code> <span className="bad">unknown server</span>
        </li>
      </ul>
    ),
  },
];

export function Layers() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      revealAll(root.current);
      const track = root.current?.querySelector<HTMLElement>(".layers__track");
      const cards = gsap.utils.toArray<HTMLElement>(".plate");
      if (!track || reducedMotion) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 900px)", () => {
        const distance = () => track.scrollWidth - window.innerWidth + 80;
        const bend = () => {
          const mid = window.innerWidth / 2;
          for (const c of cards) {
            const r = c.getBoundingClientRect();
            const off = (r.left + r.width / 2 - mid) / mid;
            c.style.transform = `perspective(1200px) rotateY(${(-off * 16).toFixed(2)}deg) translateZ(${(-Math.abs(off) * 60).toFixed(1)}px)`;
            c.style.setProperty("--dim", Math.min(0.6, Math.abs(off) * 0.4).toFixed(3));
          }
        };
        gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: root.current,
            start: "top top",
            end: () => `+=${distance()}`,
            scrub: 0.6,
            pin: ".layers__pin",
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              bend();
              const bar = root.current?.querySelector<HTMLElement>(".layers__progress i");
              if (bar) bar.style.transform = `scaleX(${self.progress})`;
            },
            onRefresh: bend,
          },
        });
        bend();
        return () =>
          cards.forEach((c) => {
            c.style.transform = "";
            c.style.removeProperty("--dim");
          });
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="armour" className="layers" data-scene="layers">
      <div className="layers__pin">
        <div className="layers__head">
          <Chapter n="06" label="The armour" />
          <h2 className="display display--md" data-reveal="lines">
            Nine plates. One seatbelt.
          </h2>
          <p data-reveal="fade">Every plate is deterministic and runs in well under a millisecond. Together they decide whether a tool call runs, asks you, or stops.</p>
        </div>
        <div className="layers__track">
          {PLATES.map((p, i) => (
            <article className="plate" key={p.name}>
              <div className="plate__top">
                <span className="plate__num">{String(i + 1).padStart(2, "0")}</span>
                <span className="plate__dot" />
              </div>
              <div className="plate__visual">{p.visual}</div>
              <h3>{p.name}</h3>
              <p>{p.catches}</p>
            </article>
          ))}
        </div>
        <div className="layers__progress" aria-hidden="true">
          <i />
        </div>
      </div>
    </section>
  );
}
