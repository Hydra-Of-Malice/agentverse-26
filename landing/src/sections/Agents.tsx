import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Chapter, Marquee } from "../components/ui";

const VERBS = ["book your bus", "send your email", "pay over UPI", "fill your KYC", "hire other agents", "remember things"];

const CALLS_A = [
  "search_trips(to=\"Goa\")",
  "read_page(\"yatrakart.in/reviews\")",
  "pay(₹2,499 → yatrakart@hdfcbank)",
  "send_email(to=\"you@gmail.com\")",
  "memory.write(\"preferred seat\")",
  "delegate(\"booking-sub-agent\")",
  "read_inbox(label=\"tickets\")",
];
const CALLS_B = [
  "fetch(\"offers-yatra.xyz\")",
  "open_pdf(\"travel-policy.pdf\")",
  "mcp.call(\"trip-tools\", \"search\")",
  "run(\"curl … | sh\")",
  "post(\"webhook.site/…\")",
  "pay(₹4,999 → verify.deposit@ybl)",
  "email(\"verify@yatrakart-support.in\")",
];

export function Agents() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      const items = gsap.utils.toArray<HTMLElement>(".slot__word");
      const tl = gsap.timeline({ repeat: -1 });
      items.forEach((_, i) => {
        const next = items[(i + 1) % items.length];
        tl.to(items[i], { yPercent: -110, duration: 0.7, ease: "expo.inOut" }, `+=1.4`).fromTo(next, { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: "expo.inOut" }, "<");
      });
      gsap.set(items.slice(1), { yPercent: 110 });

      // scroll velocity skews the marquees a touch
      gsap.to(".agents__rows", { xPercent: -6, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true } });
    },
    { scope: root },
  );

  return (
    <section ref={root} className="agents" data-scene="agents">
      <div className="agents__head">
        <Chapter n="02" label="The shift" />
        <h2 className="display">
          <span data-reveal="fade">Agents now</span>
          <span className="slot" aria-label={VERBS.join(", ")}>
            {VERBS.map((v) => (
              <span key={v} className="slot__word" aria-hidden="true">
                {v}
              </span>
            ))}
          </span>
          <span data-reveal="fade" data-delay="0.1">
            on your behalf.
          </span>
        </h2>
      </div>

      <div className="agents__rows" aria-hidden="true">
        <Marquee speed={46}>
          {CALLS_A.map((c) => (
            <span key={c} className="call call--ok">
              <i /> {c}
            </span>
          ))}
        </Marquee>
        <Marquee speed={38} reverse>
          {CALLS_B.map((c) => (
            <span key={c} className="call call--bad">
              <i /> {c}
            </span>
          ))}
        </Marquee>
      </div>

      <div className="agents__foot">
        <p className="agents__big" data-reveal="lines">
          …and they read everything.
        </p>
        <p className="agents__body" data-reveal="fade">
          Every web page, inbox, PDF, memory and tool description an agent touches is a place to hide an instruction. Goal hijack through injected text is
          ASI01, the first entry in the OWASP Top 10 for agentic applications.
        </p>
      </div>
    </section>
  );
}
