import { useMemo, useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Chapter } from "../components/ui";
import { PathList, drawIn, sketchPaths, type SketchPath } from "../components/sketch";

const PAPER = "#ece8df";
const SAFFRON = "#ff9933";
const CHECKS = ["Mandate", "Provenance", "Egress gate + vault", "Spend quarantine", "Consensus verifier"];
const OUTCOMES = [
  { y: 112, label: "allow", sub: "tool runs", color: "#4ade80" },
  { y: 262, label: "ask", sub: "read-back card → you", color: "#fbbf24" },
  { y: 412, label: "block", sub: "refused + explained", color: "#ff5a4e" },
];

type Pt = [number, number];

function arrowHead(from: Pt, to: Pt, size = 14): Pt[][] {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  return [
    [to, [to[0] - size * Math.cos(a - 0.45), to[1] - size * Math.sin(a - 0.45)]],
    [to, [to[0] - size * Math.cos(a + 0.45), to[1] - size * Math.sin(a + 0.45)]],
  ];
}

interface Group {
  back?: ReactNode;
  paths: SketchPath[];
  dashed?: SketchPath[];
  text: ReactNode;
}

/** The README's flowchart, redrawn by hand. */
function useDiagram(): Group[] {
  return useMemo(() => {
    const ink = { stroke: PAPER, strokeWidth: 1.8 };
    const groups: Group[] = [];

    groups.push({
      back: <rect x="40" y="262" width="180" height="106" rx="3" />,
      paths: sketchPaths((g, o) => [g.rectangle(40, 262, 180, 106, { ...o, fill: "rgba(108,120,255,0.22)", fillStyle: "hachure", hachureGap: 8 })], { ...ink, seed: 2 }),
      text: (
        <>
          <text x="130" y="310" className="sk-title">Agent</text>
          <text x="130" y="340" className="sk-sub">Agents SDK · Responses · MCP</text>
        </>
      ),
    });

    groups.push({
      paths: sketchPaths((g, o) => [g.line(226, 315, 316, 315, o), ...arrowHead([226, 315], [316, 315]).map(([a, b]) => g.line(a[0], a[1], b[0], b[1], o))], { ...ink, seed: 3 }),
      text: <text x="271" y="300" className="sk-sub">tool call</text>,
    });

    groups.push({
      back: <circle cx="430" cy="315" r="104" />,
      paths: sketchPaths((g, o) => [g.circle(430, 315, 214, { ...o, fill: "rgba(255,153,51,0.2)", fillStyle: "hachure", hachureGap: 7, hachureAngle: 60 })], { stroke: SAFFRON, strokeWidth: 2.4, seed: 4 }),
      text: (
        <>
          <text x="430" y="318" className="sk-title sk-title--big">Kavach</text>
          <text x="430" y="352" className="sk-deva">कवच</text>
        </>
      ),
    });

    groups.push({
      back: CHECKS.map((c, i) => <rect key={c} x="610" y={96 + i * 82} width="232" height="56" rx="3" />),
      paths: sketchPaths(
        (g, o) =>
          CHECKS.flatMap((_, i) => {
            const y = 96 + i * 82;
            return [
              g.curve([[534, 315], [570, 315 + (y + 28 - 315) * 0.5], [606, y + 28]], o),
              g.rectangle(610, y, 232, 56, { ...o, fill: i === 4 ? "rgba(108,120,255,0.18)" : undefined, fillStyle: "hachure", hachureGap: 9 }),
            ];
          }),
        { ...ink, seed: 5 },
      ),
      text: CHECKS.map((c, i) => (
        <text key={c} x="726" y={96 + i * 82 + 35} className="sk-label">
          {c}
        </text>
      )),
    });

    groups.push({
      paths: sketchPaths(
        (g, o) => [
          g.line(884, 124, 884, 452, o),
          ...CHECKS.map((_, i) => g.line(846, 124 + i * 82, 884, 124 + i * 82, o)),
          ...OUTCOMES.flatMap((out) => {
            const y = out.y + 35;
            return [g.line(884, y, 944, y, o), ...arrowHead([884, y], [944, y], 12).map(([a, b]) => g.line(a[0], a[1], b[0], b[1], o))];
          }),
        ],
        { ...ink, seed: 6 },
      ),
      text: null,
    });

    groups.push({
      back: OUTCOMES.map((out) => <rect key={out.label} x="950" y={out.y} width="214" height="70" rx="3" />),
      paths: OUTCOMES.flatMap((out, i) =>
        sketchPaths((g, o) => [g.rectangle(950, out.y, 214, 70, { ...o, fill: `${out.color}2a`, fillStyle: "solid" })], { stroke: out.color, strokeWidth: 2.2, seed: 8 + i }),
      ),
      text: OUTCOMES.map((out) => (
        <g key={out.label}>
          <text x="1057" y={out.y + 32} className="sk-label" style={{ fill: out.color }}>
            {out.label}
          </text>
          <text x="1057" y={out.y + 55} className="sk-sub">
            {out.sub}
          </text>
        </g>
      )),
    });

    groups.push({
      back: <rect x="325" y="543" width="210" height="96" rx="20" />,
      paths: sketchPaths(
        (g, o) => [
          g.ellipse(430, 560, 210, 34, o),
          g.line(325, 560, 325, 622, o),
          g.line(535, 560, 535, 622, o),
          g.arc(430, 622, 210, 34, 0, Math.PI, false, o),
        ],
        { ...ink, seed: 12 },
      ),
      dashed: sketchPaths((g, o) => [g.line(430, 424, 430, 538, { ...o, strokeLineDash: [8, 9] })], { ...ink, seed: 13 }),
      text: (
        <>
          <text x="430" y="602" className="sk-label">Flight recorder</text>
          <text x="430" y="650" className="sk-sub">sha256 chain + HMAC</text>
        </>
      ),
    });

    groups.push({
      paths: sketchPaths(
        (g, o) => [
          g.curve([[700, 560], [740, 540], [744, 512]], o),
          ...arrowHead([742, 530], [744, 510], 11).map(([a, b]) => g.line(a[0], a[1], b[0], b[1], o)),
          g.curve([[70, 470], [96, 430], [118, 380]], o),
          ...arrowHead([108, 400], [118, 378], 11).map(([a, b]) => g.line(a[0], a[1], b[0], b[1], o)),
          g.curve([[600, 616], [570, 612], [548, 598]], o),
          ...arrowHead([560, 606], [546, 597], 11).map(([a, b]) => g.line(a[0], a[1], b[0], b[1], o)),
        ],
        { stroke: SAFFRON, strokeWidth: 2, seed: 14 },
      ),
      text: (
        <>
          <text x="694" y="586" className="sk-note" textAnchor="start">rules hold a veto</text>
          <text x="40" y="500" className="sk-note" textAnchor="start">the model only ever sees ⟦PAN_1⟧</text>
          <text x="608" y="624" className="sk-note" textAnchor="start">edit one line → it fails right there</text>
          <text x="226" y="262" className="sk-note" textAnchor="start">~0.2 ms</text>
        </>
      ),
    });

    return groups;
  }, []);
}

export function HowItWorks() {
  const root = useRef<HTMLElement>(null);
  const groups = useDiagram();

  useGSAP(
    () => {
      revealAll(root.current);
      const svg = root.current?.querySelector("svg.how__svg");
      if (!svg) return;
      const tl = reducedMotion ? null : gsap.timeline({ scrollTrigger: { trigger: svg, start: "top 78%", end: "bottom 60%", scrub: 0.8 } });
      svg.querySelectorAll<SVGGElement>("g[data-order]").forEach((g, i) => {
        drawIn(g, tl, { duration: 1, stagger: 0.015, at: i * 0.7 });
        const extras = g.querySelectorAll(".sk-back, text, .dashed, .sk-fill");
        if (tl && extras.length) tl.from(extras, { opacity: 0, y: 6, duration: 0.5, stagger: 0.06 }, i * 0.7 + 0.5);
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="how" className="how" data-scene="how">
      <div className="how__head">
        <Chapter n="05" label="How it thinks" />
        <h2 className="display display--md" data-reveal="lines">
          Where did this value come from? Where is it going?
        </h2>
        <p data-reveal="fade">
          Kavach doesn’t bet on spotting the injection. It checks every tool call against what you actually asked for, where each value came from and where it is
          going. No safety decision depends on a model.
        </p>
      </div>
      <div className="how__scroll" data-cursor="drag">
        <svg className="how__svg" viewBox="0 0 1200 670" role="img" aria-label="Agent sends a tool call to Kavach, which runs five checks and decides to allow, ask you, or block, recording everything in a flight recorder.">
          {groups.map((g, i) => (
            <g key={i} data-order={i}>
              {g.back && <g className="sk-back">{g.back}</g>}
              <PathList paths={g.paths} className="draw" />
              {g.dashed && (
                <g className="dashed">
                  <PathList paths={g.dashed} />
                </g>
              )}
              {g.text}
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
