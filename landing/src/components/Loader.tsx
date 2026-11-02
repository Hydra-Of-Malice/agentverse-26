import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";

/** Counts up while the models load, draws कवच, then splits open onto the scene (calling onReveal as it opens). */
export function Loader({ progress, ready, onReveal }: { progress: number; ready: boolean; onReveal: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const shown = useRef({ v: 0 });
  const exited = useRef(false);

  // the counter eases toward real progress, never jumping backwards
  useEffect(() => {
    gsap.to(shown.current, {
      v: Math.max(shown.current.v, progress * 92),
      duration: 0.6,
      ease: "power2.out",
      onUpdate: () => {
        if (count.current) count.current.textContent = String(Math.round(shown.current.v)).padStart(3, "0");
      },
    });
  }, [progress]);

  useGSAP(
    () => {
      const text = root.current?.querySelector<SVGTextElement>(".loader__deva");
      if (!text) return;
      gsap.fromTo(text, { strokeDashoffset: 900 }, { strokeDashoffset: 0, duration: reducedMotion ? 0 : 2.4, ease: "power1.inOut" });
    },
    { scope: root },
  );

  useGSAP(
    () => {
      if (!ready || exited.current) return;
      exited.current = true;
      const tl = gsap.timeline();
      tl.to(shown.current, {
        v: 100,
        duration: reducedMotion ? 0 : 0.7,
        ease: "power2.inOut",
        onUpdate: () => {
          if (count.current) count.current.textContent = String(Math.round(shown.current.v)).padStart(3, "0");
        },
      })
        .to(".loader__deva", { fill: "rgba(255,153,51,1)", duration: 0.5 }, "<0.2")
        .to(".loader__center, .loader__corner, .loader__bar", { opacity: 0, y: -12, duration: 0.5, ease: "power2.in", stagger: 0.03 }, "+=0.25")
        .call(onReveal, [], "-=0.1")
        .to(".loader__panel--top", { yPercent: -100, duration: 1.1, ease: "expo.inOut" }, "<")
        .to(".loader__panel--bottom", { yPercent: 100, duration: 1.1, ease: "expo.inOut" }, "<")
        .set(root.current, { display: "none" });
    },
    { dependencies: [ready], scope: root },
  );

  return (
    <div ref={root} className="loader" role="status" aria-live="polite">
      <div className="loader__panel loader__panel--top" />
      <div className="loader__panel loader__panel--bottom" />
      <div className="loader__corner loader__corner--tl">KAVACH / कवच</div>
      <div className="loader__corner loader__corner--tr">AGENTVERSE ’26</div>
      <div className="loader__corner loader__corner--bl">A seatbelt for AI agents</div>
      <div className="loader__center">
        <svg viewBox="0 0 600 220" className="loader__svg" aria-hidden="true">
          <text x="300" y="150" textAnchor="middle" className="loader__deva">
            कवच
          </text>
        </svg>
        <div className="loader__status">
          <span>Arming the agent</span>
          <span ref={count} className="loader__count">
            000
          </span>
        </div>
      </div>
      <div className="loader__bar">
        <i style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} />
      </div>
    </div>
  );
}
