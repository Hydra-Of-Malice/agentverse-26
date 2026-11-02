import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll, trackSpots } from "../lib/reveal";
import { Eyebrow } from "../components/ui";

interface Plate {
  icon: string;
  name: string;
  text: string;
  example: [string, string];
}

/** The nine checks, each with a chrome icon rendered in Blender (blender/build_icons.py). */
const PLATES: Plate[] = [
  {
    icon: "mandate",
    name: "Mandate",
    text: "What you asked for, fixed from your own words before the agent reads anything. A web page can’t widen it.",
    example: ["sealed", "book YK-101 on yatrakart.in and pay"],
  },
  {
    icon: "provenance",
    name: "Provenance",
    text: "Catches a recipient, payee or amount that first appeared on a page, an inbox, a memory or a tool description, never in your request.",
    example: ["traced", "verify@yatrakart-support.in ← reviews page"],
  },
  {
    icon: "vault",
    name: "Egress gate + vault",
    text: "The model only sees handles. Real values leave only for destinations your policy allows, and base64, hex or digit-by-digit smuggling is caught.",
    example: ["vaulted", "ABCPK1234F → ⟦PAN_1⟧"],
  },
  {
    icon: "lookalike",
    name: "Look-alikes",
    text: "Homoglyphs, typo-squats and sub-brands that only look like the real merchant.",
    example: ["flagged", "pаytm.in uses a Cyrillic а"],
  },
  {
    icon: "spend",
    name: "Spend quarantine",
    text: "Each payment is an authorisation hold, captured only after every check and your approval. Duplicates and runaway retries are stopped.",
    example: ["voided", "₹4,999 hold · never captured"],
  },
  {
    icon: "consent",
    name: "Consent binding",
    text: "The approval card is built from the exact action, not a model’s summary. Approving mints a single-use token bound to its digest.",
    example: ["refused", "₹2,499 approved, ₹24,990 sent"],
  },
  {
    icon: "verifier",
    name: "Consensus verifier",
    text: "Rules, an injection tracer, an intent check and an optional OpenAI judge vote, weighted by trust. Rules hold a veto. Disagreement goes to you.",
    example: ["veto", "rules 1.0 · tracer 0.82 · judge 0.6"],
  },
  {
    icon: "recorder",
    name: "Flight recorder",
    text: "An append-only SHA-256 chain with an HMAC over every entry. Verify it, tamper-test it, replay it, export it.",
    example: ["verified", "#43 e44f… → #44 51d0…"],
  },
  {
    icon: "supply",
    name: "Supply chain",
    text: "Tool schemas are pinned on first sight, poisoned tool descriptions are traced as untrusted, and unknown tools never run.",
    example: ["pinned", "search_trips · sha256 9c1e…"],
  },
];

export function Plates() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      gsap.utils.toArray<HTMLElement>(".plate").forEach((card, i) => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: card, start: "top 90%" } });
        tl.from(card, { y: 40, opacity: 0, duration: 1.1, delay: (i % 3) * 0.08 }).from(
          card.querySelector(".plate__icon"),
          { y: 24, scale: 0.86, rotate: -8, opacity: 0, filter: "blur(8px)", duration: 1.3 },
          "<0.1",
        );
      });
    },
    { scope: root },
  );

  useEffect(() => trackSpots(root.current), []);

  return (
    <section ref={root} id="plates" className="section plates" data-scene="plates">
      <div className="wrap">
        <div className="section-head section-head--split">
          <Eyebrow n="05">The armour</Eyebrow>
          <h2 className="h2" data-reveal="lines">
            Nine plates. One seatbelt.
          </h2>
          <p className="lede" data-reveal="up">
            Every plate is deterministic and runs in well under a millisecond. No safety decision depends on a model, so Kavach works with no API key at all.
          </p>
        </div>
        <div className="plates__grid">
          {PLATES.map((p, i) => (
            <article className="plate spot" key={p.name}>
              <div className="plate__stage">
                <img className="plate__icon" src={`/icons/${p.icon}.webp`} alt="" width={240} height={240} loading="lazy" decoding="async" />
                <span className="plate__n">{String(i + 1).padStart(2, "0")}</span>
              </div>
              <div className="plate__text">
                <h3>{p.name}</h3>
                <p>{p.text}</p>
              </div>
              <div className="plate__ex">
                <span>{p.example[0]}</span>
                <code>{p.example[1]}</code>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
