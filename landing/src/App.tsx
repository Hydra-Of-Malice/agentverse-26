import { useEffect, useRef, useState } from "react";
import { ScrollTrigger, gsap, reducedMotion, startSmoothScroll } from "./lib/motion";
import { intro, measureMarkers } from "./three/director";
import type { Stage } from "./three/Stage";
import { Loader } from "./components/Loader";
import { Cursor } from "./components/Cursor";
import { Nav } from "./components/Nav";
import { Hero } from "./sections/Hero";
import { Myth } from "./sections/Myth";
import { Agents } from "./sections/Agents";
import { XRay } from "./sections/XRay";
import { Heist } from "./sections/Heist";
import { HowItWorks } from "./sections/HowItWorks";
import { Layers } from "./sections/Layers";
import { Playground } from "./sections/Playground";
import { Proof } from "./sections/Proof";
import { Integrate } from "./sections/Integrate";
import { Hackathon } from "./sections/Hackathon";
import { Finale } from "./sections/Finale";

let booted = false;

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [entered, setEntered] = useState(false);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    if (booted || !canvas.current) return;
    booted = true;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    ScrollTrigger.config({ ignoreMobileResize: true });
    startSmoothScroll().stop();
    ScrollTrigger.addEventListener("refresh", measureMarkers);

    const minTime = new Promise((r) => setTimeout(r, reducedMotion ? 300 : 1900));
    const el = canvas.current;
    (async () => {
      let stage: Stage | null = null;
      try {
        const { Stage } = await import("./three/Stage");
        stage = new Stage(el);
        await Promise.all([stage.load(setProgress), document.fonts.ready, minTime]);
        stage.start();
      } catch (err) {
        console.warn("[kavach] WebGL scene unavailable, showing the poster instead.", err);
        setWebgl(false);
        await Promise.all([document.fonts.ready, minTime]);
      }
      setProgress(1);
      setReady(true);
    })();
  }, []);

  const reveal = () => {
    setEntered(true);
    gsap.to(intro, { assemble: 1, duration: reducedMotion ? 0 : 3.4, ease: "power2.inOut" });
    requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      startSmoothScroll().start();
    });
  };

  return (
    <>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      {!webgl && <div className="stage-fallback" aria-hidden="true" />}
      <div className="grain" aria-hidden="true" />
      <Loader progress={progress} ready={ready} onReveal={reveal} />
      <Cursor />
      <Nav visible={entered} />
      <main>
        <Hero entered={entered} />
        <Myth />
        <Agents />
        <XRay />
        <Heist />
        <HowItWorks />
        <Layers />
        <Playground />
        <Proof />
        <Integrate />
        <Hackathon />
        <Finale />
      </main>
    </>
  );
}
