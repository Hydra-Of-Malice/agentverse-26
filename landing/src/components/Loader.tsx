import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { SHIELD_PATH } from "./ui";

/** A shield outline traces itself while the scene loads, the strap snaps across, then the screen fades onto the hero. */
export function Loader({ progress, ready, onReveal }: { progress: number; ready: boolean; onReveal: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const shown = useRef({ v: 0 });
  const exited = useRef(false);

  const paint = () => {
    const v = shown.current.v;
    if (bar.current) bar.current.style.transform = `scaleX(${v / 100})`;
    if (pct.current) pct.current.textContent = `${String(Math.round(v)).padStart(2, "0")}%`;
  };

  // the bar eases toward real progress and never runs backwards
  useEffect(() => {
    gsap.to(shown.current, { v: Math.max(shown.current.v, progress * 90), duration: 0.8, ease: "power2.out", onUpdate: paint });
  }, [progress]);

  useGSAP(
    () => {
      gsap.fromTo(".loader__shield", { strokeDasharray: 120, strokeDashoffset: 120 }, { strokeDashoffset: 0, duration: reducedMotion ? 0 : 1.6, ease: "power2.inOut" });
      gsap.fromTo(".loader__strap", { strokeDasharray: 40, strokeDashoffset: 40 }, { strokeDashoffset: 0, duration: reducedMotion ? 0 : 0.7, ease: "expo.inOut", delay: reducedMotion ? 0 : 1.1 });
    },
    { scope: root },
  );

  useGSAP(
    () => {
      if (!ready || exited.current) return;
      exited.current = true;
      const d = reducedMotion ? 0 : 1;
      gsap
        .timeline()
        .to(shown.current, { v: 100, duration: 0.5 * d, ease: "power2.inOut", onUpdate: paint })
        .to(".loader__inner", { opacity: 0, y: -10, scale: 0.98, duration: 0.45 * d, ease: "power2.in" }, "+=0.1")
        .call(onReveal)
        .to(root.current, { opacity: 0, duration: 0.8 * d, ease: "power2.out" })
        .set(root.current, { display: "none" });
    },
    { dependencies: [ready], scope: root },
  );

  return (
    <div ref={root} className="loader" role="status" aria-label="Loading Kavach">
      <div className="loader__inner">
        <svg viewBox="0 0 32 32" className="loader__mark" aria-hidden="true">
          <path className="loader__shield" d={SHIELD_PATH} pathLength={120} />
          <path className="loader__strap" d="M7.2 13.3 24.8 20.8" pathLength={40} />
        </svg>
        <div className="loader__track">
          <i ref={bar} />
        </div>
        <div className="loader__meta">
          <span>Kavach</span>
          <span ref={pct}>00%</span>
        </div>
      </div>
    </div>
  );
}
