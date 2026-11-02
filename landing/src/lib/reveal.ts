import { SplitText, gsap, reducedMotion } from "./motion";

/**
 * Scroll reveals, declared in markup. Call inside useGSAP so splits and triggers are cleaned up with the component.
 *   data-reveal="lines"    heading lines rise out of a mask
 *   data-reveal="up"       the element fades and rises
 *   data-reveal="stagger"  its children fade and rise one after another
 * `data-delay` adds seconds.
 */
export function revealAll(scope: Element | null) {
  if (!scope || reducedMotion) return;
  scope.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
    const kind = el.dataset.reveal;
    const delay = Number(el.dataset.delay ?? 0);
    const scrollTrigger = { trigger: el, start: "top 88%" };
    if (kind === "lines") {
      SplitText.create(el, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        linesClass: "split-line",
        onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.2, stagger: 0.08, delay, scrollTrigger }),
      });
    } else if (kind === "stagger") {
      gsap.from(el.children, { y: 26, opacity: 0, duration: 1, stagger: 0.07, delay, scrollTrigger });
    } else {
      gsap.from(el, { y: 26, opacity: 0, duration: 1.1, delay, scrollTrigger });
    }
  });
}

/** Cards that light their border under the cursor: feeds --mx/--my to every `.spot` inside `scope`. */
export function trackSpots(scope: Element | null) {
  if (!scope) return () => {};
  const move = (e: PointerEvent) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>(".spot");
    if (!card || !scope.contains(card)) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  scope.addEventListener("pointermove", move as EventListener);
  return () => scope.removeEventListener("pointermove", move as EventListener);
}
