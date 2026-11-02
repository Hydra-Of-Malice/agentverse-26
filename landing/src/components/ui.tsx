import { useEffect, useRef, type ReactNode } from "react";
import { ScrollTrigger, gsap, reducedMotion } from "../lib/motion";

export const SHIELD_PATH = "M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z";

/** The Kavach mark: a titanium shield crossed by a saffron seatbelt strap with a buckle. */
export function ShieldMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="km-body" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e9ebef" />
          <stop offset="0.45" stopColor="#9da2ab" />
          <stop offset="1" stopColor="#4a4e56" />
        </linearGradient>
        <linearGradient id="km-strap" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffb26b" />
          <stop offset="1" stopColor="#ff7a0a" />
        </linearGradient>
        <clipPath id="km-clip">
          <path d={SHIELD_PATH} />
        </clipPath>
      </defs>
      <path d={SHIELD_PATH} fill="url(#km-body)" />
      <g clipPath="url(#km-clip)">
        <path d="M2 12.2 30 24.2" stroke="url(#km-strap)" strokeWidth="4.4" />
      </g>
      <rect x="12.9" y="15" width="6.2" height="4.6" rx="1.3" fill="#0b0b0d" stroke="#fff" strokeWidth="0.9" transform="rotate(23 16 17.3)" />
      <path d={SHIELD_PATH} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.6" />
    </svg>
  );
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowUpRight({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GitHub({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
      />
    </svg>
  );
}

export function Check({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Cross({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4.5 4.5 7 7m0-7-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Label that slides up and is replaced by a copy of itself on hover. */
export function Swap({ children }: { children: string }) {
  return (
    <span className="swap">
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

/** A full-width hairline with crosshair marks where it meets the rails. */
export function Divider() {
  return (
    <div className="divider" aria-hidden="true">
      <i />
      <i />
    </div>
  );
}

export function Eyebrow({ n, children }: { n?: string; children: ReactNode }) {
  return (
    <p className="eyebrow">
      {n && <b>{n}</b>}
      {children}
    </p>
  );
}

/** Counts up to `to` the first time it scrolls into view. `format` renders each frame. */
export function Counter({ to, from = 0, duration = 1.8, format = (v: number) => Math.round(v).toLocaleString("en-IN") }: { to: number; from?: number; duration?: number; format?: (v: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion) {
      el.textContent = format(to);
      return;
    }
    const state = { v: from };
    el.textContent = format(from);
    const tween = gsap.to(state, {
      v: to,
      duration,
      ease: "expo.out",
      paused: true,
      onUpdate: () => {
        el.textContent = format(state.v);
      },
    });
    const st = ScrollTrigger.create({ trigger: el, start: "top 92%", once: true, onEnter: () => tween.play() });
    return () => {
      st.kill();
      tween.kill();
    };
    // format is a render helper; the count only needs to restart when the target changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to, from, duration]);
  return <span ref={ref} className="counter" />;
}
