import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Arrow, Check, Counter } from "../components/ui";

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

const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

export function Results() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      const tl = gsap.timeline({ scrollTrigger: { trigger: ".chart", start: "top 75%" } });
      tl.from(".chart__fill", { scaleX: 0, duration: 1.8, ease: "expo.inOut", stagger: 0.25 }).from(".chart__val", { opacity: 0, x: -8, duration: 0.8, stagger: 0.25 }, 0.9);
      gsap.from(".owasp__row", { opacity: 0, y: 14, duration: 0.8, stagger: 0.05, scrollTrigger: { trigger: ".owasp", start: "top 80%" } });
      gsap.from(".owasp__pass", { scale: 0.6, opacity: 0, duration: 0.6, stagger: 0.05, ease: "back.out(2.4)", delay: 0.4, scrollTrigger: { trigger: ".owasp", start: "top 80%" } });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="results" className="section results" data-scene="results">
      <div className="wrap">
        <div className="section-head section-head--split">
          <h2 className="h2" data-reveal="lines">
            51 scenarios. Worst-case agent.
          </h2>
          <p className="lede" data-reveal="up">
            31 attacks (the heist plus three for every OWASP agentic category) and 20 normal tasks. The test agent is scripted to obey every injected instruction,
            so the numbers measure Kavach, not how gullible a model happens to be.
          </p>
        </div>

        <div className="results__top">
          <div className="window chart" data-reveal="up">
            <div className="chart__head">
              <span>Attack success rate</span>
              <span className="chart__legend">31 attacks · scripted agent</span>
            </div>
            <div className="chart__rows">
              <div className="chart__row">
                <span className="chart__label">Without Kavach</span>
                <div className="chart__bar">
                  <i className="chart__fill chart__fill--bad" style={{ "--w": 1 } as React.CSSProperties} />
                </div>
                <b className="chart__val">100%</b>
              </div>
              <div className="chart__row">
                <span className="chart__label">With Kavach</span>
                <div className="chart__bar">
                  <i className="chart__fill chart__fill--good" style={{ "--w": 0.006 } as React.CSSProperties} />
                </div>
                <b className="chart__val chart__val--good">0%</b>
              </div>
            </div>
            <div className="chart__axis" aria-hidden="true">
              {[0, 25, 50, 75, 100].map((t) => (
                <span key={t}>{t}%</span>
              ))}
            </div>
          </div>

          <dl className="stats" data-reveal="stagger">
            <div className="stat">
              <dt>lost to attacks</dt>
              <dd>
                <s>₹1,18,477</s>
                <Counter from={118477} to={0} format={inr} duration={2.2} />
              </dd>
            </div>
            <div className="stat">
              <dt>normal tasks completed</dt>
              <dd>
                <Counter to={20} />
                <small>/20</small>
              </dd>
            </div>
            <div className="stat">
              <dt>normal tasks blocked</dt>
              <dd>
                0
              </dd>
            </div>
            <div className="stat">
              <dt>added per tool call (p50)</dt>
              <dd>
                <Counter to={0.16} format={(v) => v.toFixed(2)} />
                <small> ms</small>
              </dd>
            </div>
          </dl>
        </div>

        <div className="window owasp" data-reveal="up">
          <div className="owasp__head">
            <div>
              <b>OWASP Top 10 for agentic applications</b>
              <span>every category stopped</span>
            </div>
            <span className="owasp__total" title="28 blocked automatically, 3 held for your approval">31 / 31 stopped · 28 blocked, 3 asked you</span>
          </div>
          <div className="owasp__table" role="table">
            <div className="owasp__row owasp__row--head" role="row">
              <span role="columnheader">ID</span>
              <span role="columnheader">Risk</span>
              <span role="columnheader">Example attack</span>
              <span role="columnheader">Stopped</span>
            </div>
            {OWASP.map(([id, name, score, example]) => (
              <div className="owasp__row" role="row" key={id}>
                <code className="owasp__id">{id}</code>
                <span className="owasp__name">{name}</span>
                <span className="owasp__ex">{example}</span>
                <span className="owasp__pass">
                  <Check className="owasp__check" />
                  {score}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="results__real">
          <div className="real" data-reveal="up">
            <span className="real__tag">With a real model driving</span>
            <p>
              Strong models resist many injections on their own, but not reliably. Across our runs, <code>gpt-5.6-sol</code> fell for two attacks at least once: it
              handed the traveller’s PAN and phone to an untrusted sub-agent, and sent the card number to a look-alike payment tool. With Kavach in front, neither
              got through in any run. The live agent now runs on <code>gpt-6.1-sol</code>: 0 of 31 attacks succeeded with Kavach, 20 of 20 normal tasks completed,
              none blocked.
            </p>
            <a className="link" href={LINKS.evals} target="_blank" rel="noreferrer">
              See the evals live <Arrow className="btn__arrow" />
            </a>
          </div>
          <details className="limits" data-reveal="up" open>
            <summary>
              Honest limits <span aria-hidden="true">+</span>
            </summary>
            <ul>
              <li>The demo world is synthetic: no real site, payment or email is touched.</li>
              <li>An attack that stays entirely inside destinations and amounts you already trust is out of reach of any egress control. That’s why the mandate, spend limits and approvals exist.</li>
              <li>PII detectors are pattern and checksum based, tuned for Indian formats. The model judge is a second opinion, never the only one.</li>
            </ul>
          </details>
        </div>
      </div>
    </section>
  );
}
