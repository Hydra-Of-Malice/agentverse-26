import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, SplitText);

/** The house curve: fast out of the gate, long soft landing (cubic-bezier(0.16, 1, 0.3, 1)). */
gsap.defaults({ ease: "expo.out" });

export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

/** Shared scroll state, read by the WebGL director every frame. */
export const scroll = { y: 0, velocity: 0, progress: 0 };

export let lenis: Lenis | null = null;
const scrollFrame = (time: number) => lenis?.raf(time * 1000);

export function startSmoothScroll() {
  if (lenis) return lenis;
  lenis = new Lenis({ lerp: reducedMotion ? 1 : 0.1, wheelMultiplier: 1, smoothWheel: !reducedMotion, autoRaf: false });
  lenis.on("scroll", (l: Lenis) => {
    scroll.y = l.scroll;
    scroll.velocity = l.velocity;
    scroll.progress = l.progress;
    ScrollTrigger.update();
  });
  gsap.ticker.add(scrollFrame);
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

export function destroySmoothScroll() {
  gsap.ticker.remove(scrollFrame);
  lenis?.destroy();
  lenis = null;
}

export function scrollToTarget(target: string | number | HTMLElement, offset = 0) {
  // reduced motion: jump straight there
  if (lenis) lenis.scrollTo(target, { offset, duration: 1.5, easing: (t) => 1 - Math.pow(1 - t, 4), immediate: reducedMotion });
  else if (typeof target === "string") document.querySelector(target)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
}

export { gsap, ScrollTrigger, SplitText };
