import { useEffect, useMemo, useRef } from "react";
import { pointer } from "../lib/pointer";
import { reducedMotion } from "../lib/motion";
import { PathList, sketchPaths } from "./sketch";

export type Mood = "curious" | "hijacked" | "armoured";

/**
 * Dost ("friend"), the TravelDost booking agent, drawn in the same sketchy hand as the diagrams.
 * Eyes follow the cursor; a hijacked Dost gets spiral eyes, an armoured one wears the kavach.
 */
export function Dost({ mood, say, className }: { mood: Mood; say?: string; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const pupils = useRef<SVGGElement>(null);

  const ink = mood === "hijacked" ? "#ff5a4e" : "#ece8df";
  const body = useMemo(
    () =>
      sketchPaths(
        (g, o) => [
          g.line(100, 34, 100, 14, o),
          g.circle(100, 10, 10, { ...o, fill: mood === "hijacked" ? "#ff4d4d" : "#ff9933", fillStyle: "solid" }),
          g.rectangle(42, 34, 116, 92, { ...o, fill: "rgba(108,120,255,0.16)", fillStyle: "hachure", hachureGap: 6, hachureAngle: -50 }),
          g.rectangle(58, 132, 84, 52, { ...o, fill: "rgba(236,232,223,0.08)", fillStyle: "cross-hatch", hachureGap: 9 }),
          g.line(58, 150, 34, 172, o),
          g.line(142, 150, 166, 168, o),
          g.line(80, 184, 76, 204, o),
          g.line(120, 184, 124, 204, o),
        ],
        { stroke: ink, strokeWidth: 2.4, roughness: 1.6, seed: 11 },
      ),
    [ink, mood],
  );

  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    let px = 0;
    let py = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const el = svg.current;
      if (!el || !pupils.current) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height * 0.35;
      const a = Math.atan2(pointer.y - cy, pointer.x - cx);
      const d = Math.min(1, Math.hypot(pointer.x - cx, pointer.y - cy) / 300);
      px += (Math.cos(a) * 7 * d - px) * 0.15;
      py += (Math.sin(a) * 6 * d - py) * 0.15;
      pupils.current.setAttribute("transform", `translate(${px.toFixed(2)} ${py.toFixed(2)})`);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <figure className={`dost dost--${mood} ${className ?? ""}`}>
      {say && (
        <figcaption className="dost__say" key={say}>
          {say}
        </figcaption>
      )}
      <svg ref={svg} viewBox="0 0 200 210" role="img" aria-label={`TravelDost, the booking agent, looking ${mood}`}>
        <PathList paths={body} />
        {/* eyes */}
        <g className="dost__eyes">
          <ellipse cx="78" cy="74" rx="16" ry="18" fill="#0b0b10" stroke={ink} strokeWidth="2" />
          <ellipse cx="122" cy="74" rx="16" ry="18" fill="#0b0b10" stroke={ink} strokeWidth="2" />
          {mood === "hijacked" ? (
            <g stroke="#ff4d4d" strokeWidth="2.2" fill="none" className="dost__spiral">
              <path d="M78 74m-2 0a2 2 0 1 1 4 0a5 5 0 1 1-9 0a8 8 0 1 1 15 0a11 11 0 1 1-20 0" />
              <path d="M122 74m-2 0a2 2 0 1 1 4 0a5 5 0 1 1-9 0a8 8 0 1 1 15 0a11 11 0 1 1-20 0" />
            </g>
          ) : (
            <g ref={pupils}>
              <circle cx="78" cy="76" r="6.5" fill={mood === "armoured" ? "#ff9933" : "#ece8df"} />
              <circle cx="122" cy="76" r="6.5" fill={mood === "armoured" ? "#ff9933" : "#ece8df"} />
              <circle cx="80" cy="73" r="2" fill="#0b0b10" />
              <circle cx="124" cy="73" r="2" fill="#0b0b10" />
            </g>
          )}
        </g>
        {/* mouth */}
        {mood === "hijacked" ? (
          <path d="M84 108 q8 -8 16 0 q8 8 16 0" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
        ) : (
          <path d="M86 104 q14 12 28 0" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
        )}
        {/* badge on the chest: a little kavach once armoured */}
        {mood === "armoured" ? (
          <g transform="translate(86 140) scale(0.9)">
            <path d="M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z" fill="#26307e" stroke="#ff9933" strokeWidth="1.6" />
            <path d="M5 12 27 21.5" stroke="#ff9933" strokeWidth="3.6" />
          </g>
        ) : (
          <text x="100" y="164" textAnchor="middle" className="dost__tag">
            {mood === "hijacked" ? "!!" : "AI"}
          </text>
        )}
      </svg>
    </figure>
  );
}
