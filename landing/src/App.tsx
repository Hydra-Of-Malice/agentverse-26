import { useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger, gsap, reducedMotion, startSmoothScroll } from "./lib/motion";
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

let booted = false;

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const main = useRef<HTMLElement>(null);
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

    const minTime = new Promise((r) => setTimeout(r, reducedMotion ? 200 : 1500));
    const el = canvas.current;
    (async () => {
      try {
        const { Stage } = await import("./three/Stage");
        const stage: Stage = new Stage(el);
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
      <canvas ref={canvas} className="stage" aria-hidden="true" />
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
