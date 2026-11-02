import { SplitText, gsap, reducedMotion } from "./motion";

/**
 * Scroll reveals, declared in markup:
 *   data-reveal="lines"  headline lines slide up out of a mask
 *   data-reveal="fade"   fade and rise
 *   data-reveal="chars"  characters scramble in (short mono labels)
 * Call inside useGSAP so the splits and triggers are cleaned up with the component.
 */
export function revealAll(scope: Element | null) {
  if (!scope) return;
  scope.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
    const kind = el.dataset.reveal;
    const delay = Number(el.dataset.delay ?? 0);
    const trigger = { trigger: el, start: "top 86%" };
    if (reducedMotion) {
      gsap.set(el, { opacity: 1 });
      return;
    }
    if (kind === "lines") {
      SplitText.create(el, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        linesClass: "split-line",
        onSplit: (self) =>
          gsap.from(self.lines, { yPercent: 108, rotate: 2, duration: 1.15, stagger: 0.09, ease: "expo.out", delay, scrollTrigger: trigger }),
      });
      gsap.set(el, { opacity: 1 });
    } else if (kind === "chars") {
      const text = el.textContent ?? "";
      gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2, delay, scrollTrigger: trigger });
      gsap.to(el, { duration: 1.1, delay, scrambleText: { text, chars: "01⟦⟧#$%/<>_", speed: 0.6 }, scrollTrigger: trigger });
    } else {
      gsap.fromTo(el, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 1.1, ease: "power3.out", delay, scrollTrigger: trigger });
    }
  });
}
