# Kavach landing page

The one-page site for **Kavach — a seatbelt for AI agents**. It tells the story from start to end and sends visitors to
the live agent. It is static: no backend calls, nothing to configure except where the "Launch the agent" buttons point.

**Concept.** *Karna was born with armour. Your agent wasn't.* In the Mahabharata, Karna's *kavach* made him unbreakable.
The centrepiece is a 3D armour shell: about 600 overlapping metal plates (modelled in Blender) laid out on a golden-angle
spiral around a glowing agent core. As you scroll, the shell flares open while attacks reach the core, then snaps shut
and starts deflecting them. In the finale it opens like a flower and the Kavach badge rises out of it.

## Run it

```bash
cd landing
npm install
npm run dev          # http://localhost:5180
npm run build        # static site in dist/
```

Point the CTAs at the deployed dashboard (the Render blueprint in `../render.yaml`) before you build:

```bash
VITE_DEMO_URL=https://your-kavach.onrender.com npm run build
```

Without it, the buttons open `http://localhost:8765`, the local server from `project/README.md`. `dist/` deploys to any
static host (Vercel, Netlify, Render static site, GitHub Pages).

## The page, top to bottom

| # | Section | What happens |
|---|---|---|
| — | Loader | कवच is drawn stroke by stroke while the models load, then the screen splits open and the plates fly in to assemble |
| 01 | The myth | Pinned. "Karna was born with armour. Your agent wasn't." lights up word by word; the shell flares open |
| 02 | The shift | Rolling verbs ("Agents now *pay over UPI*…") and two rows of real and poisoned tool calls |
| 03 | The attack | A fake YatraKart review page. An x-ray lens follows the cursor and reveals the white-on-white injection; the TravelDost character gets hijacked the moment you find it |
| 04 | The heist | Pinned, scroll-scrubbed. The README's Goa bus heist, call by call, without and with Kavach |
| 05 | How it thinks | The architecture as an Excalidraw-style sketch (rough.js) that draws itself as you scroll |
| 06 | The armour | Nine plates in a pinned horizontal carousel, each with a small live visual |
| 07 | Try it | Three demos running in the browser: the vault (secrets → `⟦PAN_1⟧` handles), consent bound to a real SHA-256 digest, and a hash-chained flight recorder you can tamper with |
| 08 | The proof | 100% → 0%, the OWASP Agentic Top 10 grid, real-model results and honest limits, all from `project/evals/results/` |
| 09 | Build | Agents SDK, MCP and Responses API snippets |
| 10 | AgentVerse '26 | The hackathon timeline with a live "day N of 31" marker, and the team |
| 11 | Finale | "Arm your agent." The badge rises from the shell; launch button, links, footer |

Scroll is smoothed with Lenis and choreographed with GSAP ScrollTrigger. Phones get native swipe carousels and
unpinned sections, and `prefers-reduced-motion` turns the motion off.

## How it's built

```
blender/build_models.py   builds public/models/*.glb and public/poster.jpg (Blender 4.2+, headless)
src/three/                the WebGL layer (three.js + postprocessing)
  Stage.ts                renderer, bloom/AgX/grain/vignette, giant word plane, rings, emblem, cursor raycast, adaptive DPR
  Armour.ts               the instanced plate shell: assembly, flare, cursor ripple, impact flashes (custom emissive)
  Core.ts                 the noise-displaced agent core and its light
  Particles.ts            dust, plus attack (red) and normal (indigo) tool-call packets that bounce or pass
  director.ts             scroll → scene keyframes; sections drop `data-scene` markers into the page
src/sections/             one file per chapter
src/components/           loader, nav, cursor, rough.js sketch marks, the Dost character, small UI pieces
src/lib/                  Lenis + GSAP setup, pointer, SHA-256 + canonical JSON, PII detectors
```

The 3D chunk is lazy-loaded. If WebGL is unavailable the page still works, with the Blender poster as the backdrop.

### Rebuilding the models

```bash
npm run models                                                  # scale.glb + emblem.glb
blender -b -P blender/build_models.py -- public/models --poster /tmp/poster.png   # then convert to public/poster.jpg
```

`scale.glb` is one lamellar plate: a domed spade shape with a central spine and a rivet, hinged at its origin, hanging
along −Y and facing +Z. The site instances it. `emblem.glb` is the Kavach mark: the shield outline from the dashboard
favicon, extruded and bevelled, with a boolean-clipped saffron strap and a buckle frame.

## Facts on the page

Numbers come from `project/README.md` and `project/evals/results/REPORT-scripted.md` (generated 2 Nov 2026). Event
details come from the root `README.md`. The playground runs entirely in the browser and only illustrates the ideas;
the real checks live in `project/kavach/`.
