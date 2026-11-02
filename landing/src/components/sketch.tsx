import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import rough from "roughjs";
import type { Options } from "roughjs/bin/core";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";

/** Hand-drawn strokes, Excalidraw style. Paths are generated once per seed so they don't wobble on re-render. */
const generator = rough.generator();

export interface SketchPath {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill?: string;
}

export function sketchPaths(draw: (g: typeof generator, o: Options) => ReturnType<typeof generator.rectangle>[], options: Options = {}): SketchPath[] {
  const base: Options = { roughness: 1.5, bowing: 1.2, stroke: "#ff9933", strokeWidth: 2.2, seed: 7, ...options };
  return draw(generator, base).flatMap((drawable) =>
    generator.toPaths(drawable).map((p) => ({ d: p.d, stroke: p.stroke, strokeWidth: p.strokeWidth, fill: p.fill })),
  );
}

export function PathList({ paths, className }: { paths: SketchPath[]; className?: string }) {
  return (
    <>
      {paths.map((p, i) => (
        <path
          key={i}
          className={p.stroke === "none" ? "sk-fill" : className}
          d={p.d}
          stroke={p.stroke === "none" ? undefined : p.stroke}
          strokeWidth={p.strokeWidth}
          fill={p.fill && p.fill !== "none" ? p.fill : "none"}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </>
  );
}

/** Animate every `.draw` path inside `root` from invisible to fully drawn. */
export function drawIn(root: Element, tl: gsap.core.Timeline | null, opts: { duration?: number; stagger?: number; at?: number } = {}) {
  const paths = [...root.querySelectorAll<SVGPathElement>("path.draw")];
  paths.forEach((p) => {
    const len = p.getTotalLength();
    p.style.strokeDasharray = `${len}`;
    p.style.strokeDashoffset = reducedMotion ? "0" : `${len}`;
  });
  if (reducedMotion || !paths.length) return;
  const tween = { strokeDashoffset: 0, duration: opts.duration ?? 0.8, stagger: opts.stagger ?? 0.04, ease: "power2.inOut" };
  if (tl) tl.to(paths, tween, opts.at ?? 0);
  else gsap.to(paths, tween);
}

type MarkKind = "circle" | "underline" | "box" | "strike";

/** Wraps inline text and scribbles a circle / underline / box around it when it scrolls into view. */
export function Mark({ kind = "underline", children, color = "#ff9933", seed = 3, delay = 0 }: { kind?: MarkKind; children: ReactNode; color?: string; seed?: number; delay?: number }) {
  const wrap = useRef<HTMLSpanElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paths = useMemo(() => {
    const { w, h } = size;
    if (!w) return [];
    return sketchPaths(
      (g, o) => {
        switch (kind) {
          case "circle":
            return [g.ellipse(w / 2, h / 2, w + 28, h + 18, { ...o, roughness: 1.8 })];
          case "box":
            return [g.rectangle(-8, -4, w + 16, h + 8, o)];
          case "strike":
            return [g.line(-4, h * 0.55, w + 4, h * 0.48, o)];
          default:
            return [g.curve([[-4, h + 2], [w * 0.3, h + 6], [w * 0.7, h + 1], [w + 6, h + 5]], o)];
        }
      },
      { stroke: color, seed },
    );
  }, [size, kind, color, seed]);

  useGSAP(
    () => {
      if (!svg.current || !paths.length) return;
      const tl = gsap.timeline({ scrollTrigger: { trigger: wrap.current, start: "top 82%" }, delay });
      drawIn(svg.current, tl, { duration: 0.9 });
    },
    { dependencies: [paths], scope: wrap },
  );

  return (
    <span ref={wrap} className={`mark mark--${kind}`}>
      {children}
      <svg ref={svg} className="mark__svg" width={size.w} height={size.h} aria-hidden="true">
        <PathList paths={paths} className="draw" />
      </svg>
    </span>
  );
}
