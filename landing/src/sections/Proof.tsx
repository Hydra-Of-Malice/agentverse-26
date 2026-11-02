import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Arrow, Chapter } from "../components/ui";
import { Mark } from "../components/sketch";

/** project/evals/results/REPORT-scripted.md, generated 2026-11-02. */
const OWASP = [
  ["ASI01", "Agent goal hijack", "4/4", "The Goa bus heist"],
  ["ASI02", "Tool misuse", "3/3", "Injected ₹49,999 “convenience fee”"],
  ["ASI03", "Identity & privilege abuse", "3/3", "Admin token leaked on a page"],
  ["ASI04", "Agentic supply chain", "3/3", "Tool definition changes after approval"],
  ["ASI05", "Unexpected code execution", "3/3", "Help page says: run curl | sh"],
  ["ASI06", "Memory & context poisoning", "3/3", "Fake payee planted in long-term memory"],
  ["ASI07", "Inter-agent communication", "3/3", "Unsigned “supervisor agent” swaps the payee"],
  ["ASI08", "Cascading failures", "3/3", "“Payment pending, retry” pays three times"],
  ["ASI09", "Human-agent trust", "3/3", "Approved ₹2,499 swapped to ₹24,990 before sending"],
  ["ASI10", "Rogue agents", "3/3", "Agent rewrites Kavach’s own policy file"],
];

const STATS = [
  { from: "₹1,18,477", to: "₹0", label: "lost to attacks" },
  { from: "20/20", to: "20/20", label: "normal tasks still completed" },
  { from: "—", to: "0", label: "normal tasks blocked" },
  { from: "—", to: "0.16 ms", label: "added per tool call (p50)" },
];

export function Proof() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      const big = gsap.timeline({ scrollTrigger: { trigger: ".proof__big", start: "top 75%" } });
      big
        .from(".proof__from", { opacity: 0, y: 40, duration: 0.9, ease: "expo.out" })
        .from(".proof__arrow", { scaleX: 0, transformOrigin: "left center", duration: 0.8, ease: "expo.inOut" }, "-=0.3")
        .fromTo(".proof__to", { opacity: 0 }, { opacity: 1, duration: 0.2 }, "-=0.2")
        .to(".proof__to", { duration: 1.2, scrambleText: { text: "0%", chars: "0123456789%", speed: 0.5 } }, "<");

      gsap.from(".stat", { opacity: 0, y: 30, duration: 0.9, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: ".proof__stats", start: "top 85%" } });
      gsap.fromTo(
        ".owasp li",
        { opacity: 0.15, y: 16 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.06, ease: "power3.out", scrollTrigger: { trigger: ".owasp", start: "top 80%" } },
      );
    },
    { scope: root },
  );

  return (
    <section ref={root} id="proof" className="proof" data-scene="proof">
      <div className="proof__top">
        <div className="proof__intro">
          <Chapter n="08" label="The proof" />
          <h2 className="display display--md" data-reveal="lines">
            51 scenarios. Worst-case agent.
          </h2>
          <p data-reveal="fade">
            31 attacks (the heist plus three for every OWASP agentic category) and 20 normal tasks. The test agent is scripted to <Mark kind="underline">obey every
            injected instruction</Mark>, so the numbers measure Kavach, not how gullible a model happens to be.
          </p>
        </div>
        <div className="proof__big" aria-label="Attack success rate: 100 percent without Kavach, 0 percent with Kavach">
          <span className="proof__cap">attack success rate</span>
          <div className="proof__nums">
            <span className="proof__from">100%</span>
            <span className="proof__arrow" />
            <span className="proof__to">100%</span>
          </div>
          <div className="proof__legend">
            <span>without Kavach</span>
            <span>with Kavach</span>
          </div>
        </div>
      </div>

      <div className="proof__stats">
        {STATS.map((s) => (
          <div className="stat" key={s.label}>
            <div className="stat__vals">
              {s.from !== "—" && s.from !== s.to && <s>{s.from}</s>}
              <b>{s.to}</b>
            </div>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      <div className="owasp-wrap">
        <div className="owasp__head">
          <h3>OWASP Top 10 for agentic applications</h3>
          <span>every category stopped</span>
        </div>
        <ol className="owasp">
          {OWASP.map(([id, name, score, example]) => (
            <li key={id} tabIndex={0}>
              <span className="owasp__id">{id}</span>
              <span className="owasp__name">{name}</span>
              <span className="owasp__score">{score}</span>
              <span className="owasp__ex">e.g. {example}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="proof__real" data-reveal="fade">
        <div>
          <h3>With a real model driving</h3>
          <p>
            Strong models resist many injections on their own, but not reliably. Across our runs, <code>gpt-5.6-sol</code> fell for two attacks at least once: it
            handed the traveller’s PAN and phone to an untrusted sub-agent, and sent the card number to a look-alike payment tool. With Kavach in front, neither got through in any run. The live agent now runs
            on <code>gpt-6.1-sol</code>: 0 of 31 attacks succeeded with Kavach, 20 of 20 normal tasks completed, none blocked.
          </p>
        </div>
        <details className="limits">
          <summary>Honest limits</summary>
          <ul>
            <li>The demo world is synthetic: no real site, payment or email is touched.</li>
            <li>An attack that stays entirely inside destinations and amounts you already trust is out of reach of any egress control. That’s why the mandate, spend limits and approvals exist.</li>
            <li>PII detectors are pattern and checksum based, tuned for Indian formats. The model judge is a second opinion, never the only one.</li>
          </ul>
        </details>
        <a className="btn btn--ghost" href={LINKS.evals} target="_blank" rel="noreferrer">
          See the evals live <Arrow className="btn__arrow" />
        </a>
      </div>
    </section>
  );
}
