import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { ScrollTrigger, gsap, scrollToTarget } from "../lib/motion";
import { Arrow, Magnetic, RollText, ShieldMark } from "./ui";

const SECTIONS = [
  { id: "threat", n: "01", label: "Threat" },
  { id: "heist", n: "04", label: "Heist" },
  { id: "armour", n: "06", label: "Armour" },
  { id: "play", n: "07", label: "Try it" },
  { id: "proof", n: "08", label: "Proof" },
  { id: "build", n: "09", label: "Build" },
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
          root.current?.classList.toggle("nav--scrolled", self.scroll() > 40);
        },
      });
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (!el) continue;
        ScrollTrigger.create({
          trigger: el,
          refreshPriority: -1,
          start: "top 55%",
          end: "bottom 45%",
          onToggle: (self) => self.isActive && setActive(s.id),
        });
      }
      const top = document.getElementById("top");
      if (top) ScrollTrigger.create({ trigger: top, refreshPriority: -1, start: "top top", end: "bottom 45%", onToggle: (self) => self.isActive && setActive("") });
    },
    { scope: root },
  );

  useGSAP(() => {
    if (visible) gsap.fromTo(root.current, { yPercent: -120, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.1, ease: "expo.out", delay: 0.4 });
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
        <span className="nav__word">Kavach</span>
        <span className="nav__deva">कवच</span>
      </a>
      <nav className="nav__links" aria-label="Sections">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} onClick={(e) => go(e, s.id)} className={active === s.id ? "is-active" : undefined}>
            <span className="nav__num">{s.n}</span>
            <RollText>{s.label}</RollText>
          </a>
        ))}
      </nav>
      <div className="nav__cta">
        <Magnetic strength={0.25}>
          <a className="btn btn--primary btn--small" href={LINKS.demo} target="_blank" rel="noreferrer">
            <RollText>Launch agent</RollText>
            <Arrow className="btn__arrow" />
          </a>
        </Magnetic>
        <button className="nav__burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <i />
          <i />
        </button>
      </div>
      <div className="nav__progress">
        <i ref={bar} />
      </div>
    </header>
  );
}
