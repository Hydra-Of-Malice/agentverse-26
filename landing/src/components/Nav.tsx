import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { ScrollTrigger, gsap, scrollToTarget } from "../lib/motion";
import { Arrow, GitHub, ShieldMark, Swap } from "./ui";

const SECTIONS = [
  { id: "problem", label: "Problem" },
  { id: "how", label: "How it works" },
  { id: "plates", label: "Armour" },
  { id: "play", label: "Try it" },
  { id: "results", label: "Results" },
  { id: "build", label: "Developers" },
];

export function Nav({ visible }: { visible: boolean }) {
  const root = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [active, setActive] = useState("");
  const [open, setOpen] = useState(false);

  useGSAP(
    () => {
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          if (bar.current) bar.current.style.transform = `scaleX(${self.progress})`;
        },
      });
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (!el) continue;
        ScrollTrigger.create({
          trigger: el,
          refreshPriority: -1,
          start: "top 50%",
          end: "bottom 50%",
          onToggle: (self) => setActive((a) => (self.isActive ? s.id : a === s.id ? "" : a)),
        });
      }
      const top = document.getElementById("top");
      if (top) ScrollTrigger.create({ trigger: top, refreshPriority: -1, start: "top top", end: "bottom 50%", onToggle: (self) => self.isActive && setActive("") });
      // the bar turns light while it floats over a light section
      for (const el of document.querySelectorAll<HTMLElement>("[data-theme='light']")) {
        ScrollTrigger.create({ trigger: el, refreshPriority: -1, start: "top 40px", end: "bottom 40px", toggleClass: { targets: root.current!, className: "nav--light" } });
      }
    },
    { scope: root },
  );

  useGSAP(() => {
    if (visible) gsap.fromTo(root.current, { y: -24, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, delay: 0.35 });
  }, [visible]);

  const go = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setOpen(false);
    scrollToTarget(`#${id}`);
  };

  return (
    <header ref={root} className={`nav${open ? " nav--open" : ""}`} style={{ opacity: visible ? undefined : 0 }}>
      <a href="#top" className="nav__brand" onClick={(e) => go(e, "top")} aria-label="Kavach, back to top">
        <ShieldMark className="nav__mark" />
        <span>Kavach</span>
        <span className="nav__deva" aria-hidden="true">
          कवच
        </span>
      </a>
      <nav className="nav__links" aria-label="Sections">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} onClick={(e) => go(e, s.id)} className={active === s.id ? "is-active" : undefined}>
            {s.label}
          </a>
        ))}
      </nav>
      <div className="nav__cta">
        <a className="nav__gh" href={LINKS.repo} target="_blank" rel="noreferrer">
          <GitHub className="btn__icon" />
          GitHub
        </a>
        <a className="btn btn--primary btn--small" href={LINKS.demo} target="_blank" rel="noreferrer">
          <Swap>Launch agent</Swap>
          <Arrow className="btn__arrow" />
        </a>
        <button className="nav__burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <i />
          <i />
        </button>
      </div>
      <div className="nav__progress" aria-hidden="true">
        <i ref={bar} />
      </div>
    </header>
  );
}
