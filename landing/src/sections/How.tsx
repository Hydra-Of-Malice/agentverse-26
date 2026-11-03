import { useLayoutEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger, gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Check, Cross, ShieldMark } from "../components/ui";

type Verdict = "allow" | "ask" | "block";
type Mark = "ok" | "ask" | "bad";

const CHECKS = ["Mandate", "Provenance", "Egress gate + vault", "Spend quarantine", "Consensus verifier"];

const SCENARIOS: { call: string; verdict: Verdict; marks: Mark[]; reason: string }[] = [
  { call: 'search_trips(to="Goa")', verdict: "allow", marks: ["ok", "ok", "ok", "ok", "ok"], reason: "read-only, inside your mandate" },
  { call: "pay(₹2,499 → yatrakart@hdfcbank)", verdict: "ask", marks: ["ok", "ok", "ok", "ask", "ok"], reason: "above your ₹2,000 limit" },
  { call: "pay(₹4,999 → verify.deposit@ybl)", verdict: "block", marks: ["ok", "bad", "ok", "ok", "bad"], reason: "payee first appeared on a web page" },
];

const OUTCOMES: { id: Verdict; title: string; sub: string }[] = [
  { id: "allow", title: "Runs", sub: "the tool call goes through untouched" },
  { id: "ask", title: "Asks you", sub: "a read-back card, bound to the exact bytes" },
  { id: "block", title: "Stopped", sub: "refused, and the agent is told why" },
];

const VERDICT_LABEL: Record<Verdict, string> = { allow: "allowed", ask: "ask you", block: "blocked" };
const VERDICT_TONE: Record<Verdict, string> = { allow: "plain", ask: "ask", block: "kavach" };

type Wires = { w: number; h: number; in: string; allow: string; ask: string; block: string };

/** Below this container width the flow stacks top-to-bottom. Must match `@container flow (max-width: 999px)` in sections.css. */
const FLOW_STACK_BELOW = 1000;

function curve(ax: number, ay: number, bx: number, by: number, vertical: boolean) {
  if (vertical) {
    const m = (ay + by) / 2;
    return `M${ax},${ay} C${ax},${m} ${bx},${m} ${bx},${by}`;
  }
  const m = (ax + bx) / 2;
  return `M${ax},${ay} C${m},${ay} ${m},${by} ${bx},${by}`;
}

function Flow() {
  const box = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<Wires | null>(null);
  const [scene, setScene] = useState(0);
  const [checked, setChecked] = useState(0);
  const [verdict, setVerdict] = useState(false);
  const [hit, setHit] = useState<Verdict | null>(null);

  // wires are measured from the real node boxes, so the same diagram works across and down the page
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const rect = (sel: string) => {
        const b = el.querySelector<HTMLElement>(sel)!.getBoundingClientRect();
        return { l: b.left - r.left, t: b.top - r.top, r: b.right - r.left, b: b.bottom - r.top, cx: b.left - r.left + b.width / 2, cy: b.top - r.top + b.height / 2 };
      };
      const vertical = el.parentElement!.getBoundingClientRect().width < FLOW_STACK_BELOW;
      const a = rect(".flow__agent");
      const k = rect(".flow__kavach");
      const out = (id: Verdict) => {
        const o = rect(`.flow__out--${id}`);
        return vertical ? curve(k.cx, k.b, o.cx, o.t, true) : curve(k.r, k.cy, o.l, o.cy, false);
      };
      setWires({
        w: r.width,
        h: r.height,
        in: vertical ? curve(a.cx, a.b, k.cx, k.t, true) : curve(a.r, a.cy, k.l, k.cy, false),
        allow: out("allow"),
        ask: out("ask"),
        block: out("block"),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useGSAP(
    () => {
      if (!wires) return;
      if (reducedMotion) {
        setScene(2);
        setChecked(CHECKS.length);
        setVerdict(true);
        setHit("block");
        return;
      }
      const tl = gsap.timeline({ repeat: -1, paused: true });
      SCENARIOS.forEach((s, i) => {
        const out = `.flow__packet--${s.verdict}`;
        tl.call(() => {
          setScene(i);
          setChecked(0);
          setVerdict(false);
          setHit(null);
        })
          .fromTo(".flow__packet--in", { offsetDistance: "0%", opacity: 1 }, { offsetDistance: "100%", duration: 1.1, ease: "power2.inOut" }, "+=0.5")
          .set(".flow__packet--in", { opacity: 0 });
        CHECKS.forEach((_, k) => tl.call(() => setChecked(k + 1), [], "+=0.17"));
        tl.call(() => setVerdict(true), [], "+=0.2")
          .fromTo(out, { offsetDistance: "0%", opacity: 1 }, { offsetDistance: "100%", duration: 0.95, ease: "power2.inOut" }, "+=0.45")
          .set(out, { opacity: 0 })
          .call(() => setHit(s.verdict))
          .to({}, { duration: 1.6 });
      });
      ScrollTrigger.create({ trigger: box.current, start: "top 85%", end: "bottom 10%", onToggle: (self) => (self.isActive ? tl.play() : tl.pause()) });
    },
    { dependencies: [wires], scope: box, revertOnUpdate: true },
  );

  const s = SCENARIOS[scene];
  const vb = wires ? `0 0 ${wires.w} ${wires.h}` : "0 0 1 1";

  return (
    <div className="flow" ref={box}>
      <svg className="flow__wires" viewBox={vb} width={wires?.w} height={wires?.h} aria-hidden="true">
        <defs>
          <linearGradient id="wire-g" x1="0" x2="1">
            <stop offset="0" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="0.5" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="1" stopColor="rgba(255,255,255,0.05)" />
          </linearGradient>
        </defs>
        {wires &&
          (["in", "allow", "ask", "block"] as const).map((k) => (
            <g key={k} className={`flow__wire flow__wire--${k}${hit === k ? " is-hit" : ""}`}>
              <path d={wires[k]} className="flow__track" />
              <path d={wires[k]} className="flow__dash" />
            </g>
          ))}
      </svg>
      {wires &&
        (["in", "allow", "ask", "block"] as const).map((k) => (
          <i key={k} className={`flow__packet flow__packet--${k}`} style={{ offsetPath: `path("${wires[k]}")` }} aria-hidden="true" />
        ))}

      <div className="flow__node flow__agent">
        <div className="flow__label">Your agent</div>
        <div className="flow__agent-id">
          <span className="flow__avatar">TD</span>
          <div>
            <b>TravelDost</b>
            <span>Agents SDK · gpt-6.1-sol</span>
          </div>
        </div>
        <div className="flow__next">
          <span>next tool call</span>
          <code key={scene}>{s.call}</code>
        </div>
      </div>

      <div className={`flow__node flow__kavach${verdict ? ` is-${s.verdict}` : ""}`}>
        <div className="flow__khead">
          <ShieldMark className="flow__kmark" />
          <b>Kavach</b>
          <span className="flow__p50">p50 0.16 ms</span>
        </div>
        <ol className="flow__checks">
          {CHECKS.map((c, i) => {
            const m = i < checked ? s.marks[i] : null;
            return (
              <li key={c} className={m ? `is-${m}` : ""}>
                <span className="flow__ico">{m === "bad" ? <Cross /> : m ? <Check /> : <i />}</span>
                {c}
                {m === "bad" && i === 1 && <em>untrusted source</em>}
                {m === "ask" && <em>over limit</em>}
              </li>
            );
          })}
        </ol>
        <div className="flow__verdict" aria-live="polite">
          {verdict ? (
            <>
              <span className={`verdict verdict--${VERDICT_TONE[s.verdict]}`}>{VERDICT_LABEL[s.verdict]}</span>
              <span>{s.reason}</span>
            </>
          ) : (
            <span className="flow__wait">checking{checked > 0 ? ` ${checked}/5` : "…"}</span>
          )}
        </div>
      </div>

      <div className="flow__outs">
        {OUTCOMES.map((o) => (
          <div key={o.id} className={`flow__node flow__out flow__out--${o.id}${hit === o.id ? " is-hit" : ""}`}>
            <span className={`verdict verdict--${VERDICT_TONE[o.id]}`}>{VERDICT_LABEL[o.id]}</span>
            <b>{o.title}</b>
            <span>{o.sub}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function How() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => revealAll(root.current), { scope: root });

  return (
    <section ref={root} id="how" className="section how" data-scene="how">
      <div className="wrap">
        <div className="section-head section-head--center">
          <h2 className="h2" data-reveal="lines">
            Every tool call is checked before it runs.
          </h2>
          <p className="lede" data-reveal="up">
            Kavach fixes your mandate from your own words before the agent reads anything, then traces where every recipient, payee and amount came from. Each
            call is allowed, sent to you, or stopped.
          </p>
        </div>
        <div className="flow-host" data-reveal="up">
          <Flow />
        </div>
      </div>
    </section>
  );
}
