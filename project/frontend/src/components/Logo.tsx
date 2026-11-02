import { useId } from "react";
import { cx } from "../lib/format";

const SHIELD = "M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z";

/** The Kavach mark, same as the landing page: a titanium shield crossed by a saffron seatbelt strap and buckle. */
export function ShieldMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`kb-${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e9ebef" />
          <stop offset="0.45" stopColor="#9da2ab" />
          <stop offset="1" stopColor="#4a4e56" />
        </linearGradient>
        <linearGradient id={`ks-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffb26b" />
          <stop offset="1" stopColor="#ff7a0a" />
        </linearGradient>
        <clipPath id={`kc-${id}`}>
          <path d={SHIELD} />
        </clipPath>
      </defs>
      <path d={SHIELD} fill={`url(#kb-${id})`} />
      <g clipPath={`url(#kc-${id})`}>
        <path d="M2 12.2 30 24.2" stroke={`url(#ks-${id})`} strokeWidth="4.4" />
      </g>
      <rect x="12.9" y="15" width="6.2" height="4.6" rx="1.3" fill="#0b0b0d" stroke="#fff" strokeWidth="0.9" transform="rotate(23 16 17.3)" />
      <path d={SHIELD} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.6" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <ShieldMark className="h-7 w-7 shrink-0" />
      <span className="font-display text-[19px] leading-none tracking-[-0.01em] text-ink">Kavach</span>
      <span className="font-deva text-[14px] leading-none text-faint">कवच</span>
    </div>
  );
}
