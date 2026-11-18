import { useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger, destroySmoothScroll, gsap, reducedMotion, startSmoothScroll } from "./lib/motion";
import { intro, measureMarkers } from "./three/director";
import type { Stage } from "./three/Stage";
import { Loader } from "./components/Loader";
import { Nav } from "./components/Nav";
import { Divider } from "./components/ui";
import { Hero } from "./sections/Hero";
import { Myth } from "./sections/Myth";
import { Problem } from "./sections/Problem";
import { XRay } from "./sections/XRay";
import { Heist } from "./sections/Heist";
import { How } from "./sections/How";
import { Plates } from "./sections/Plates";
import { Playground } from "./sections/Playground";
import { Results } from "./sections/Results";
import { Integrate } from "./sections/Integrate";
import { Hackathon } from "./sections/Hackathon";
import { Finale } from "./sections/Finale";

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const main = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [entered, setEntered] = useState(false);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    if (!canvas.current) return;
    let cancelled = false;
    let sceneReady = false;
    let contextLost = false;
    let stage: Stage | undefined;
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    ScrollTrigger.config({ ignoreMobileResize: true });
    startSmoothScroll().stop();
    ScrollTrigger.addEventListener("refresh", measureMarkers);

    let minimumTimer: ReturnType<typeof setTimeout>;
    const minTime = new Promise<void>((r) => { minimumTimer = setTimeout(r, reducedMotion ? 200 : 1500); });
    // Bound the entire boot, including the scene's code download and fonts. Late assets can
    // still fill in after the content is usable; a stalled connection never traps the visitor.
    const LOAD_BUDGET_MS = 9000;
    let budgetTimer: ReturnType<typeof setTimeout>;
    const budget = new Promise<void>((r) => { budgetTimer = setTimeout(r, LOAD_BUDGET_MS); });
    const el = canvas.current;
    const scene = (async () => {
      try {
        const { Stage } = await import("./three/Stage");
        if (cancelled) return;
        stage = new Stage(el);
        stage.onContextLost(() => {
          contextLost = true;
          console.warn("[kavach] WebGL context lost, showing the poster instead.");
          if (!cancelled) setWebgl(false);
        });
        stage.onTooSlow(() => {
          contextLost = true;
          console.warn("[kavach] The 3D scene is rendering too slowly here, showing the poster instead.");
          if (!cancelled) setWebgl(false);
        });
        await stage.load((value) => { if (!cancelled) setProgress(value); });
        if (!cancelled && !contextLost) {
          stage.start();
          sceneReady = true;
          setWebgl(true);
        }
      } catch (err) {
        console.warn("[kavach] WebGL scene unavailable, showing the poster instead.", err);
        stage?.dispose();
        if (!cancelled) setWebgl(false);
      }
    })();
    void Promise.race([Promise.all([scene, document.fonts.ready, minTime]), budget]).then(() => {
      if (cancelled) return;
      clearTimeout(budgetTimer);
      if (!sceneReady) setWebgl(false);
      setProgress(1);
      setReady(true);
    });
    return () => {
      cancelled = true;
      clearTimeout(minimumTimer);
      clearTimeout(budgetTimer);
      stage?.dispose();
      ScrollTrigger.removeEventListener("refresh", measureMarkers);
      destroySmoothScroll();
      history.scrollRestoration = previousRestoration;
    };
  }, []);

  // the hairlines between sections draw outward from the centre
  useGSAP(
    () => {
      if (reducedMotion) return;
      gsap.utils.toArray<HTMLElement>(".divider").forEach((el) =>
        gsap.fromTo(el, { "--draw": 0 }, { "--draw": 1, duration: 1.6, ease: "expo.inOut", scrollTrigger: { trigger: el, start: "top 96%" } }),
      );
      // the light sheet rises into place like a card being slid over the scene
      gsap.fromTo(".sheet", { scale: 0.95, y: 60 }, { scale: 1, y: 0, ease: "none", scrollTrigger: { trigger: ".sheet", start: "top bottom", end: "top 25%", scrub: true } });
    },
    { scope: main },
  );

  const reveal = () => {
    setEntered(true);
    gsap.to(intro, { assemble: 1, duration: reducedMotion ? 0 : 3, ease: "power3.inOut" });
    requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      startSmoothScroll().start();
    });
  };

  return (
    <>
      {/* Hidden, not removed, when the poster takes over: a stopped scene would leave its last frame showing through. */}
      <canvas ref={canvas} className="stage" aria-hidden="true" hidden={!webgl} />
      {!webgl && <div className="stage-fallback" aria-hidden="true" />}
      <Loader progress={progress} ready={ready} onReveal={reveal} />
      <Nav visible={entered} />
      <main ref={main}>
        <Hero entered={entered} />
        <Myth />
        <Divider />
        <Problem />
        <XRay />
        <Heist />
        <How />
        <Plates />
        <div className="sheet theme-light" data-theme="light">
          <Playground />
          <Divider />
          <Results />
        </div>
        <Integrate />
        <Hackathon />
        <Finale />
      </main>
    </>
  );
}
