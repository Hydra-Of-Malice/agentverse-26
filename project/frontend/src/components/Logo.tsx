import { useId } from "react";
import { cx } from "../lib/format";

/** Shield with a saffron seatbelt strap and buckle. */
export function ShieldMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`kg-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5866e0" />
          <stop offset="1" stopColor="#1b2363" />
        </linearGradient>
        <clipPath id={`kc-${id}`}>
          <path d="M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z" />
        </clipPath>
      </defs>
      <path d="M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z" fill={`url(#kg-${id})`} />
      <path d="M16 4.6 6.6 8.1v7.1c0 5.9 3.9 10.5 9.4 12.2" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="1" />
      <g clipPath={`url(#kc-${id})`}>
        <path d="M2 12 30 24" stroke="#ff9933" strokeWidth="4.2" />
      </g>
      <rect x="13" y="15" width="6" height="4.6" rx="1.2" fill="#fff" transform="rotate(23 16 17.3)" />
    </svg>
  );
}

export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <ShieldMark className="h-8 w-8 shrink-0 drop-shadow-[0_4px_10px_rgba(255,153,51,0.25)]" />
      <div className="leading-none">
        <div className="flex items-baseline gap-2">
          <span className="text-[19px] font-bold tracking-tight text-white">Kavach</span>
          <span className="font-deva text-[13px] font-medium text-saffron/90">कवच</span>
        </div>
        {!compact && <div className="mt-1 text-[11px] font-medium tracking-wide text-slate-400">A seatbelt for AI agents</div>}
      </div>
    </div>
  );
}
