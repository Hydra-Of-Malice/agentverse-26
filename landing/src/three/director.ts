import { scroll } from "../lib/motion";

/**
 * The WebGL scene is one long shot. Sections drop markers (`data-scene="name"`) into the page; the director reads
 * where the middle of the viewport sits between two markers and blends their keyframes. The stage then eases its
 * real state toward that target, so fast scrolling still produces smooth motion.
 */
export interface SceneState {
  x: number; // shell position, in units at the hero's scale
  y: number;
  z: number;
  scale: number;
  open: number; // 0 = scales shut, 1 = flared open
  spin: number; // extra turn speed
  tilt: number;
  core: number; // core brightness
  danger: number; // 0..1 core and impacts turn red
  gold: number; // 0..1 plates warm up to gold
  attack: number; // share of attack packets in flight
  benign: number; // share of normal tool calls in flight
  shield: number; // 0 = attacks reach the core, 1 = they bounce off
  emblem: number; // the shield badge (finale)
  dim: number; // overall light, lowered behind dense sections; 0 means the light sheet covers the canvas
}

const BASE: SceneState = {
  x: 0, y: 0, z: 0, scale: 1, open: 0.18, spin: 0, tilt: 0, core: 1, danger: 0, gold: 0,
  attack: 0, benign: 0.25, shield: 1, emblem: 0, dim: 1,
};

export const KEYFRAMES: Record<string, Partial<SceneState>> = {
  // a titanium horizon under the hero type, pole tilted toward the camera so the spiral shows
  hero: { y: -4.1, scale: 1.55, open: 0.04, tilt: 0.55, attack: 0.32, benign: 0.45, core: 1.1 },
  myth: { x: 3.5, scale: 0.88, open: 1, core: 1.4, attack: 0, benign: 0, tilt: 0.12 },
  // far back and faint: the activity stack carries this section
  problem: { x: 0.6, y: 0.2, z: -6, open: 0.6, benign: 0.9, attack: 0.3, shield: 0, danger: 0.35, dim: 0.18 },
  xray: { x: 2.3, z: -2.2, open: 0.95, danger: 0.55, attack: 0.55, shield: 0, benign: 0.2, dim: 0.42 },
  // far back and faint: the two run logs carry this section
  "heist-open": { z: -5.5, y: 0.6, open: 0.95, danger: 0.7, attack: 0.6, shield: 0, benign: 0, dim: 0.16 },
  "heist-shut": { z: -5.5, y: 0.6, open: 0.05, danger: 0, attack: 0.6, shield: 1, benign: 0.3, dim: 0.16 },
  // behind the Kavach node in the diagram: the armour literally sits where the checks run
  how: { z: -2.6, y: -0.55, scale: 0.72, open: 0.35, attack: 0.25, shield: 1, benign: 0.5, dim: 0.42 },
  plates: { z: -3.4, scale: 1.1, open: 0.5, spin: 1.2, attack: 0.25, benign: 0.4, dim: 0.26, tilt: 0.25 },
  play: { z: -3, dim: 0 },
  results: { z: -3, dim: 0 },
  build: { x: 2.4, z: -2.2, open: 0.2, gold: 0.25, dim: 0.4, benign: 0.7, attack: 0.3 },
  hack: { z: -3.4, y: -0.6, open: 0.35, gold: 0.35, dim: 0.3, benign: 0.5 },
  "finale-pre": { y: -0.6, scale: 1, open: 0.6, gold: 0.8, core: 1.4, attack: 0.3, benign: 0.3, dim: 0.85 },
  finale: { y: 0.72, scale: 0.84, open: 1.15, gold: 1, core: 1.7, emblem: 1, benign: 0.2 },
  // then it lifts away so the call to action has a clean stage
  "finale-cta": { y: 4.4, scale: 0.7, open: 0.8, gold: 1, core: 1.4, emblem: 0.4, benign: 0.1, dim: 0.75 },
  footer: { y: 5.5, scale: 0.7, open: 0.4, gold: 1, core: 1.2, benign: 0.1, dim: 0.45 },
};

const KEYS = Object.keys(BASE) as (keyof SceneState)[];

function frame(name: string): SceneState {
  return { ...BASE, ...(KEYFRAMES[name] ?? {}) };
}

/** Intro progress (loader → assembled shell), tweened outside the scroll timeline. */
export const intro = { assemble: 0 };

export const target: SceneState = { ...frame("hero") };
export const current: SceneState = { ...frame("hero") };

let markers: { y: number; state: SceneState }[] = [{ y: 0, state: frame("hero") }];

export function measureMarkers() {
  const found = [...document.querySelectorAll<HTMLElement>("[data-scene]")].map((el) => {
    const r = el.getBoundingClientRect();
    return { y: r.top + window.scrollY + r.height / 2, state: frame(el.dataset.scene ?? "hero") };
  });
  if (found.length) markers = found.sort((a, b) => a.y - b.y);
}

const smooth = (t: number) => t * t * (3 - 2 * t);

export function updateDirector(dt: number) {
  const line = scroll.y + window.innerHeight / 2;
  let a = markers[0];
  let b = markers[0];
  let t = 0;
  if (line >= markers[markers.length - 1].y) {
    a = b = markers[markers.length - 1];
  } else if (line > markers[0].y) {
    for (let i = 0; i < markers.length - 1; i++) {
      if (line >= markers[i].y && line < markers[i + 1].y) {
        a = markers[i];
        b = markers[i + 1];
        t = smooth((line - a.y) / Math.max(1, b.y - a.y));
        break;
      }
    }
  }
  const k = 1 - Math.exp(-dt * 3.2);
  for (const key of KEYS) {
    target[key] = a.state[key] + (b.state[key] - a.state[key]) * t;
    current[key] += (target[key] - current[key]) * k;
  }
  return current;
}
