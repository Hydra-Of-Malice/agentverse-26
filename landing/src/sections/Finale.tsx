import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { SplitText, gsap, reducedMotion, scrollToTarget } from "../lib/motion";
import { Arrow, Magnetic, RollText, ShieldMark } from "../components/ui";
import { Dost } from "../components/Dost";

export function Finale() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (reducedMotion) return;
      const split = SplitText.create(".finale__title", { type: "chars", mask: "chars" });
      gsap.from(split.chars, {
        yPercent: 120,
        rotate: 8,
        duration: 1.2,
        stagger: 0.035,
        ease: "expo.out",
        scrollTrigger: { trigger: ".finale__title", start: "top 80%" },
      });
      gsap.from(".finale__cta, .finale__links > *", { opacity: 0, y: 30, duration: 1, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: ".finale__cta", start: "top 90%" } });
      gsap.fromTo(".footer__deva", { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: ".footer", start: "top bottom", end: "bottom bottom", scrub: true } });
    },
    { scope: root },
  );

  return (
    <section ref={root} className="finale">
      <i className="marker" data-scene="finale-pre" style={{ top: 0 }} />
      <div className="finale__stage" data-scene="finale">
        <p className="finale__kicker">Karna was born with it. Your agent can have it in one line.</p>
        <h2 className="finale__title">Arm your agent.</h2>
        <div className="finale__cta" data-scene="finale-cta">
          <Magnetic strength={0.4}>
            <a className="orb" href={LINKS.demo} target="_blank" rel="noreferrer" data-cursor="launch">
              <span className="orb__ring" />
              <span className="orb__label">
                <RollText>Launch the agent</RollText>
                <Arrow className="orb__arrow" />
              </span>
            </a>
          </Magnetic>
          <Dost mood="armoured" say="Armoured. Book away." className="finale__dost" />
        </div>
        <div className="finale__links">
          <a href={LINKS.attackLab} target="_blank" rel="noreferrer">
            <RollText>Attack Lab</RollText> <Arrow className="btn__arrow" />
          </a>
          <a href={LINKS.evals} target="_blank" rel="noreferrer">
            <RollText>Evals</RollText> <Arrow className="btn__arrow" />
          </a>
          <a href={LINKS.repo} target="_blank" rel="noreferrer">
            <RollText>Source code</RollText> <Arrow className="btn__arrow" />
          </a>
        </div>
      </div>

      <footer className="footer" data-scene="footer">
        <div className="footer__cols">
          <div className="footer__brand">
            <ShieldMark className="footer__mark" />
            <div>
              <b>Kavach</b>
              <span>A seatbelt for AI agents.</span>
            </div>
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
          </div>
          <div>
            <h4>For</h4>
            <a href={LINKS.event} target="_blank" rel="noreferrer">
              HackIndia AgentVerse ’26
            </a>
            <span>supported by OpenAI</span>
          </div>
        </div>
        <div className="footer__deva" aria-hidden="true">
          कवच
        </div>
        <div className="footer__fine">
          <span>MIT licence · The demo world is synthetic: no real site, payment or email is touched.</span>
          <button className="linkish" onClick={() => scrollToTarget(0)}>
            Back to top ↑
          </button>
        </div>
      </footer>
    </section>
  );
}
