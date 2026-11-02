import { useEffect, useRef, useState } from "react";
import { coarsePointer, gsap, reducedMotion } from "../lib/motion";

/** A dot and a lagging ring. Elements with `data-cursor="label"` grow the ring and show the label. */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState("");
  const [state, setState] = useState<"idle" | "link" | "label" | "hidden">("idle");

  useEffect(() => {
    if (coarsePointer || reducedMotion || !dot.current || !ring.current) return;
    document.documentElement.classList.add("has-cursor");
    const dx = gsap.quickTo(dot.current, "x", { duration: 0.08 });
    const dy = gsap.quickTo(dot.current, "y", { duration: 0.08 });
    const rx = gsap.quickTo(ring.current, "x", { duration: 0.45, ease: "power3.out" });
    const ry = gsap.quickTo(ring.current, "y", { duration: 0.45, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      dx(e.clientX);
      dy(e.clientY);
      rx(e.clientX);
      ry(e.clientY);
    };
    const over = (e: Event) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-cursor], a, button, input, textarea, [role=tab]");
      if (!el) {
        setState("idle");
        setLabel("");
      } else if (el.dataset.cursor === "none") {
        setState("hidden");
        setLabel("");
      } else if (el.dataset.cursor) {
        setState("label");
        setLabel(el.dataset.cursor);
      } else {
        setState("link");
        setLabel("");
      }
    };
    const down = () => ring.current?.classList.add("is-down");
    const up = () => ring.current?.classList.remove("is-down");
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerover", over);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      document.documentElement.classList.remove("has-cursor");
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerover", over);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  if (coarsePointer || reducedMotion) return null;
  return (
    <>
      <div ref={ring} className={`cursor-ring cursor-ring--${state}`} aria-hidden="true">
        <span>{label}</span>
      </div>
      <div ref={dot} className={`cursor-dot${state === "hidden" ? " cursor-dot--hidden" : ""}`} aria-hidden="true" />
    </>
  );
}
