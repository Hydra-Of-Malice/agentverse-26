import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { SplitText, gsap, reducedMotion, scrollToTarget } from "../lib/motion";
import { Arrow, Magnetic, RollText } from "../components/ui";

export function Hero({ entered }: { entered: boolean }) {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (!entered) return;
      const d = reducedMotion ? 0 : 1;
      const split = SplitText.create(".hero__title", { type: "lines,words,chars", mask: "lines" });
      const tl = gsap.timeline({ delay: 0.5 * d });
      tl.from(split.chars, { yPercent: 115, duration: 1.3 * d, stagger: 0.022, ease: "expo.out" }, 0.9)
        .from(".hero__meta > *", { opacity: 0, y: 14, duration: 0.8 * d, stagger: 0.08, ease: "power3.out" }, 1.1)
        .from(".hero__aside > *", { opacity: 0, y: 24, duration: 1 * d, stagger: 0.1, ease: "power3.out" }, 1.4)
        .from(".hero__stats li", { opacity: 0, y: 16, duration: 0.8 * d, stagger: 0.07, ease: "power3.out" }, 1.6)
        .from(".hero__scroll", { opacity: 0, duration: 1 * d }, 2);

      // the hero type drifts apart as you leave
      gsap.to(".hero__title", { yPercent: -30, opacity: 0, ease: "none", scrollTrigger: { trigger: root.current, start: "top top", end: "bottom 20%", scrub: true } });
      gsap.to(".hero__aside, .hero__stats, .hero__meta", { y: -80, opacity: 0, ease: "none", scrollTrigger: { trigger: root.current, start: "20% top", end: "bottom 30%", scrub: true } });
    },
    { dependencies: [entered], scope: root },
  );

  return (
    <section ref={root} id="top" className="hero" data-scene="hero" style={{ visibility: entered ? undefined : "hidden" }}>
      <div className="hero__meta">
        <span className="pill">
          <i className="pill__dot" /> HackIndia AgentVerse ’26
        </span>
        <span className="pill pill--ghost">Supported by OpenAI</span>
      </div>

      <h1 className="hero__title">
        <span className="sr-only">Kavach: </span>
        A seatbelt
        <br />
        for <em>AI agents.</em>
      </h1>

      <div className="hero__aside">
        <p>
          <span className="deva">कवच</span> <b>Kavach</b>, “armour”, sits between an AI agent and its tools. Every tool call passes through it before it runs, and
          the dangerous ones never do.
        </p>
        <div className="hero__ctas">
          <Magnetic>
            <a className="btn btn--primary" href={LINKS.demo} target="_blank" rel="noreferrer" data-cursor="open">
              <RollText>Launch the agent</RollText>
              <Arrow className="btn__arrow" />
            </a>
          </Magnetic>
          <a
            className="btn btn--ghost"
            href="#heist"
            onClick={(e) => {
              e.preventDefault();
              scrollToTarget("#heist");
            }}
          >
            <RollText>Watch the heist</RollText>
          </a>
        </div>
      </div>

      <ul className="hero__stats" aria-label="Headline results">
        <li>
          <b>100% → 0%</b>
          <span>attack success</span>
        </li>
        <li>
          <b>0</b>
          <span>false positives</span>
        </li>
        <li>
          <b>&lt;1 ms</b>
          <span>per tool call</span>
        </li>
      </ul>

      <button className="hero__scroll" onClick={() => scrollToTarget("#threat")} aria-label="Scroll to the story">
        <span>Scroll to arm</span>
        <i />
      </button>
    </section>
  );
}
