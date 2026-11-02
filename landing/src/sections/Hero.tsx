import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { SplitText, gsap, reducedMotion } from "../lib/motion";
import { sceneStats } from "../lib/stats";
import { Arrow, ArrowUpRight, GitHub, Swap } from "../components/ui";

const STACK = ["OpenAI Agents SDK", "Responses API", "Model Context Protocol", "Azure OpenAI", "Python 3.11+", "Any MCP client"];

/** Live numbers from the 3D scene: every packet that reaches the shell is a checked call; red ones bounce. */
function SceneTicker() {
  const checked = useRef<HTMLElement>(null);
  const blocked = useRef<HTMLElement>(null);
  useEffect(() => {
    const tick = () => {
      if (checked.current) checked.current.textContent = sceneStats.checked.toLocaleString("en-IN");
      if (blocked.current) blocked.current.textContent = sceneStats.blocked.toLocaleString("en-IN");
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  return (
    <p className="ticker" aria-hidden="true">
      <span className="ticker__live">
        <i /> Live in this scene
      </span>
      <span>
        <b ref={checked}>0</b> tool calls checked
      </span>
      <span>
        <b ref={blocked} className="ticker__bad">
          0
        </b>{" "}
        attacks deflected
      </span>
    </p>
  );
}

export function Hero({ entered }: { entered: boolean }) {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (!entered) return;
      const d = reducedMotion ? 0 : 1;
      const split = SplitText.create(".hero__title", { type: "lines", mask: "lines", linesClass: "split-line" });
      gsap
        .timeline({ delay: 0.15 * d })
        .from(".hero__pill", { y: -10, opacity: 0, duration: 1 * d })
        .from(split.lines, { yPercent: 105, duration: 1.4 * d, stagger: 0.1 }, 0.1)
        .from(".hero__sub", { y: 18, opacity: 0, duration: 1.2 * d }, 0.45)
        .from(".hero__ctas > *", { y: 16, opacity: 0, duration: 1.1 * d, stagger: 0.07 }, 0.6)
        .from(".ticker", { opacity: 0, duration: 1.2 * d }, 1.1)
        .from(".hero__stack", { opacity: 0, y: 12, duration: 1.2 * d }, 1.2);

      if (reducedMotion) return;
      gsap.to(".hero__inner", { y: -90, opacity: 0, ease: "none", scrollTrigger: { trigger: root.current, start: "top top", end: "65% top", scrub: true } });
      gsap.to(".hero__stack", { opacity: 0, ease: "none", scrollTrigger: { trigger: root.current, start: "5% top", end: "35% top", scrub: true } });
    },
    { dependencies: [entered], scope: root },
  );

  return (
    <section ref={root} id="top" className="hero" data-scene="hero" style={{ visibility: entered ? undefined : "hidden" }}>
      <div className="wrap hero__inner">
        <a className="pill hero__pill" href={LINKS.event} target="_blank" rel="noreferrer">
          <i className="pill__dot" />
          <span>
            <b>HackIndia AgentVerse ’26</b>
            <span className="hero__pill-sub"> · supported by OpenAI</span>
          </span>
          <span className="pill__tag">
            Event <ArrowUpRight className="btn__arrow" />
          </span>
        </a>

        <h1 className="h1 hero__title">
          <span className="sr-only">Kavach: </span>A seatbelt for <span className="hero__accent">AI agents.</span>
        </h1>

        <p className="lede hero__sub">
          Kavach sits between your agent and its tools. Every call is checked against what you actually asked for, so a poisoned web page can’t spend your money
          or leak your PAN.
        </p>

        <div className="hero__ctas">
          <a className="btn btn--primary" href={LINKS.demo} target="_blank" rel="noreferrer">
            <Swap>Launch the agent</Swap>
            <Arrow className="btn__arrow" />
          </a>
          <a className="btn btn--ghost" href={LINKS.repo} target="_blank" rel="noreferrer">
            <GitHub className="btn__icon" />
            <Swap>Read the source</Swap>
          </a>
        </div>

        <SceneTicker />
      </div>

      <div className="hero__stack" aria-label="Works with">
        <span className="hero__stack-label">Works with</span>
        <ul>
          {STACK.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
