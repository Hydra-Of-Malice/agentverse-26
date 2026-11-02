import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { SplitText, gsap, reducedMotion, scrollToTarget } from "../lib/motion";
import { trackSpots } from "../lib/reveal";
import { Arrow, ArrowUpRight, GitHub, ShieldMark, Swap } from "../components/ui";

export function Finale() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (reducedMotion) return;
      SplitText.create(".finale__title", {
        type: "chars",
        mask: "chars",
        autoSplit: true,
        onSplit: (self) => gsap.from(self.chars, { yPercent: 110, duration: 1.3, stagger: 0.03, scrollTrigger: { trigger: ".finale__title", start: "top 82%" } }),
      });
      gsap.from(".finale__sub, .finale__ctas > *, .finale__links > *", { opacity: 0, y: 20, duration: 1.1, stagger: 0.06, scrollTrigger: { trigger: ".finale__sub", start: "top 90%" } });
      gsap.fromTo(".footer__word", { yPercent: 30, opacity: 0 }, { yPercent: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: ".footer", start: "top bottom", end: "bottom bottom", scrub: true } });
    },
    { scope: root },
  );

  useEffect(() => trackSpots(root.current), []);

  return (
    <section ref={root} className="finale">
      <i className="marker" data-scene="finale-pre" style={{ top: 0 }} />
      <div className="finale__stage" data-scene="finale">
        <h2 className="h1 finale__title">Arm your agent.</h2>
      </div>
      <div className="wrap finale__inner" data-scene="finale-cta">
        <p className="lede finale__sub">Karna was born with it. Your agent can have it in one line. Open the live agent, run the heist yourself, and watch every call land in the flight recorder.</p>
        <div className="finale__ctas">
          <a className="btn btn--primary" href={LINKS.demo} target="_blank" rel="noreferrer">
            <Swap>Launch the agent</Swap>
            <Arrow className="btn__arrow" />
          </a>
          <a className="btn btn--ghost" href={LINKS.repo} target="_blank" rel="noreferrer">
            <GitHub className="btn__icon" />
            <Swap>Star on GitHub</Swap>
          </a>
        </div>
        <div className="finale__links">
          <a className="spot" href={LINKS.attackLab} target="_blank" rel="noreferrer">
            <b>Attack Lab</b>
            <span>fire the 31 attacks yourself</span>
            <ArrowUpRight className="finale__arrow" />
          </a>
          <a className="spot" href={LINKS.evals} target="_blank" rel="noreferrer">
            <b>Evals</b>
            <span>every scenario, every verdict</span>
            <ArrowUpRight className="finale__arrow" />
          </a>
          <a className="spot" href={LINKS.integrate} target="_blank" rel="noreferrer">
            <b>Integrate</b>
            <span>Agents SDK, Responses, MCP</span>
            <ArrowUpRight className="finale__arrow" />
          </a>
        </div>
      </div>

      <footer className="footer" data-scene="footer">
        <div className="wrap">
          <div className="footer__cols">
            <div className="footer__brand">
              <ShieldMark className="footer__mark" />
              <div>
                <b>Kavach</b>
                <span>A seatbelt for AI agents.</span>
              </div>
            </div>
            <div>
              <h4>Product</h4>
              <a href={LINKS.demo} target="_blank" rel="noreferrer">
                Live agent
              </a>
              <a href={LINKS.dashboard} target="_blank" rel="noreferrer">
                Dashboard
              </a>
              <a href={LINKS.attackLab} target="_blank" rel="noreferrer">
                Attack Lab
              </a>
              <a href={LINKS.evals} target="_blank" rel="noreferrer">
                Evals
              </a>
            </div>
            <div>
              <h4>Built with</h4>
              <span>OpenAI Agents SDK</span>
              <span>Responses API</span>
              <span>Model Context Protocol</span>
            </div>
            <div>
              <h4>Team</h4>
              <a href={LINKS.aditya} target="_blank" rel="noreferrer">
                Aditya Arnav
              </a>
              <a href={LINKS.pallab} target="_blank" rel="noreferrer">
                Pallab Das
              </a>
              <a href={LINKS.event} target="_blank" rel="noreferrer">
                HackIndia AgentVerse ’26
              </a>
            </div>
          </div>
          <div className="footer__word" aria-hidden="true">
            kavach<span lang="hi">कवच</span>
          </div>
          <div className="footer__fine">
            <span>MIT licence · The demo world is synthetic: no real site, payment or email is touched.</span>
            <button className="link" onClick={() => scrollToTarget(0)}>
              Back to top ↑
            </button>
          </div>
        </div>
      </footer>
    </section>
  );
}
