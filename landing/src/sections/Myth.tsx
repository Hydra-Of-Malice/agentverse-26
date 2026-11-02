import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { SplitText, gsap, reducedMotion } from "../lib/motion";

/** One sentence, lit word by word as it scrolls past, while the shell flares open beside it. */
export function Myth() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (reducedMotion) return;
      const words = SplitText.create(".myth__line", { type: "words", wordsClass: "myth__word" }).words;
      gsap.fromTo(
        words,
        { opacity: 0.14 },
        { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: ".myth__line", start: "top 78%", end: "bottom 42%", scrub: 0.4 } },
      );
      gsap.from(".myth__meta", { opacity: 0, y: 16, duration: 1.1, scrollTrigger: { trigger: root.current, start: "top 70%" } });
    },
    { scope: root },
  );

  return (
    <section ref={root} className="myth" data-scene="myth">
      <div className="wrap myth__inner">
        <p className="myth__meta">
          <span className="myth__deva" lang="hi">
            कवच
          </span>
          <span>
            <b>kavach</b> /kə·vətʃ/ · noun · armour
          </span>
        </p>
        <p className="myth__line">
          In the Mahabharata, Karna was born wearing armour no weapon could pierce. Your agent was born with nothing between a poisoned web page and your bank
          account.
        </p>
      </div>
    </section>
  );
}
