import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { ScrollTrigger, gsap, reducedMotion, scrollToTarget } from "../lib/motion";
import { Arrow, GitHub, ShieldMark, Swap } from "./ui";

/** A compact floating bar: the mark, the source, and the way in. */
export function Nav({ visible }: { visible: boolean }) {
  const root = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          if (bar.current) bar.current.style.transform = `scaleX(${self.progress})`;
          root.current?.classList.toggle("nav--scrolled", self.scroll() > 24);
        },
      });
      // the bar turns light while it floats over the light sheet
      for (const el of document.querySelectorAll<HTMLElement>("[data-theme='light']")) {
        ScrollTrigger.create({ trigger: el, refreshPriority: -1, start: "top 36px", end: "bottom 36px", toggleClass: { targets: root.current!, className: "nav--light" } });
      }
    },
    { scope: root },
  );

  useGSAP(() => {
    if (visible) gsap.fromTo(root.current, { y: reducedMotion ? 0 : -20, opacity: 0 }, { y: 0, opacity: 1, duration: reducedMotion ? 0 : 1.2, delay: reducedMotion ? 0 : 0.35 });
  }, [visible]);

  return (
    <header ref={root} className="nav" style={{ opacity: visible ? undefined : 0 }} inert={!visible}>
      <a
        href="#top"
        className="nav__brand"
        aria-label="Kavach, back to top"
        onClick={(e) => {
          e.preventDefault();
          scrollToTarget(0);
        }}
      >
        <ShieldMark className="nav__mark" />
        <span>Kavach</span>
      </a>
      <span className="nav__sep" aria-hidden="true" />
      <a className="nav__gh" href={LINKS.repo} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
        <GitHub className="btn__icon" />
        <span>GitHub</span>
      </a>
      <a className="btn btn--primary btn--small nav__cta" href={LINKS.demo} target="_blank" rel="noreferrer">
        <Swap>Launch agent</Swap>
        <Arrow className="btn__arrow" />
      </a>
      <span className="nav__progress" aria-hidden="true">
        <i ref={bar} />
      </span>
    </header>
  );
}
