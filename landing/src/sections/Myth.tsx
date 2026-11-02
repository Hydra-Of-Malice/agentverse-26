import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { SplitText, gsap, reducedMotion } from "../lib/motion";
import { Chapter } from "../components/ui";
import { Mark } from "../components/sketch";

/** Pinned statement: the words light up as you scroll. */
export function Myth() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const words = SplitText.create(".myth__line", { type: "words" }).words;
      if (reducedMotion) return;
      const tl = gsap.timeline({
        scrollTrigger: { trigger: root.current, start: "top top", end: "+=180%", scrub: 0.6, pin: ".myth__pin" },
      });
      tl.fromTo(words, { opacity: 0.1, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", stagger: 0.12, duration: 0.5, ease: "none" })
        .from(".myth__note", { opacity: 0, x: -30, duration: 0.6 }, "-=0.6")
        .from(".myth__coda", { opacity: 0, y: 30, duration: 0.6 }, "-=0.2")
        .to({}, { duration: 0.6 });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="threat" className="myth" data-scene="myth">
      <div className="myth__pin">
        <Chapter n="01" label="The myth" />
        <p className="myth__line">Karna was born with armour.</p>
        <p className="myth__line myth__line--b">Your agent wasn’t.</p>
        <aside className="myth__note">
          <span className="deva myth__deva">कवच</span>
          <p>
            <b>kavach</b> <i>/kə·vətʃ/</i>, noun. Armour. In the Mahabharata, the warrior Karna was born wearing a kavach that no weapon could pierce.
          </p>
        </aside>
        <p className="myth__coda">
          Today’s agents book tickets, send email and move money, with <Mark kind="underline">nothing</Mark> between a poisoned web page and your bank account.
        </p>
      </div>
    </section>
  );
}
