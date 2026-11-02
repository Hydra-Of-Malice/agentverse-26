import { useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import { coarsePointer, gsap, reducedMotion } from "../lib/motion";

/** Shield with a saffron seatbelt strap and buckle (same mark as the dashboard). */
export function ShieldMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="km-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5866e0" />
          <stop offset="1" stopColor="#1b2363" />
        </linearGradient>
        <clipPath id="km-c">
          <path d="M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z" />
        </clipPath>
      </defs>
      <path d="M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z" fill="url(#km-g)" />
      <g clipPath="url(#km-c)">
        <path d="M2 12 30 24" stroke="#ff9933" strokeWidth="4.2" />
      </g>
      <rect x="13" y="15" width="6" height="4.6" rx="1.2" fill="#fff" transform="rotate(23 16 17.3)" />
    </svg>
  );
}

/** Letters roll up one after another on hover. */
export function RollText({ children }: { children: string }) {
  return (
    <span className="roll" aria-label={children}>
      <span className="roll__inner" aria-hidden="true">
        {[...children].map((ch, i) => (
          <span key={i} style={{ "--i": i } as React.CSSProperties}>
            {ch === " " ? " " : ch}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Pulls its child toward the cursor while hovered. */
export function Magnetic({ children, strength = 0.35 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useGSAP(() => {
    const el = ref.current;
    if (!el || coarsePointer || reducedMotion) return;
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    };
    const leave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  });
  return (
    <span ref={ref} className="magnetic">
      {children}
    </span>
  );
}

export function Chapter({ n, label }: { n: string; label: string }) {
  return (
    <div className="chapter">
      <span className="chapter__num">{n}</span>
      <span className="chapter__rule" />
      <span className="chapter__label">{label}</span>
    </div>
  );
}

export function Marquee({ children, speed = 40, reverse = false }: { children: ReactNode; speed?: number; reverse?: boolean }) {
  return (
    <div className={`marquee${reverse ? " marquee--reverse" : ""}`} style={{ "--speed": `${speed}s` } as React.CSSProperties}>
      <div className="marquee__track">
        <div className="marquee__group">{children}</div>
        <div className="marquee__group" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 12 12 4M5.5 4H12v6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
