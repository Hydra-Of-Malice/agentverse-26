# Kavach landing page

The one-page site for **Kavach — a seatbelt for AI agents**. It tells the story from start to end and sends visitors to
the live agent. It is static: no backend calls, nothing to configure except where the "Launch the agent" buttons point.

**Concept.** *Karna was born with armour. Your agent wasn't.* In the Mahabharata, Karna's *kavach* made him unbreakable.
The centrepiece is a 3D armour shell: about 600 overlapping titanium plates (modelled in Blender) laid out on a
golden-angle spiral around a glowing agent core. It rises like a horizon under the hero, flares open while attacks reach
the core, snaps shut to deflect them, and in the finale opens like a flower in anodised saffron as the Kavach badge rises
out of it.

**Design.** Minimal and product-like, with the motion doing the explaining: a dark titanium palette with one accent.
Saffron means "Kavach stepped in"; everything else is a shade of grey, with no traffic-light colours. Hairline rails and crosshair dividers, Cal Sans for display type, Inter for text and Geist Mono for labels. The story
sections are dark and cinematic. The playground and results sit on a light sheet that slides over the scene. Every
animation either reveals content, shows a state change, or runs a live demo.

## Run it

```bash
cd landing
npm install
npm run dev          # http://localhost:5180
npm run build        # static site in dist/
```

Live at **https://kavach.pallabdas.me**. "Launch the agent" opens the dashboard on the same site, at
https://kavach.pallabdas.me/app, and starts the Goa bus heist. The Vercel address remains available at
https://agentverse26.vercel.app.

Locally, the buttons follow the build:

| Command | "Launch the agent" goes to |
|---|---|
| `npm run dev` | `http://localhost:5173` (the dashboard dev server: `cd project/frontend && npm run dev`, with the Kavach server on :8765 for live data, or `?mock=1`) |
| `npm run build` | `/app` on the same host, like production. `vite preview` has no `/app`; serve `dist/` with the dashboard copied into `dist/app` the way `vercel.json` does |
| `VITE_DEMO_URL=http://localhost:8765 npm run build` | a local Kavach server that serves the dashboard |

`dist/` deploys to any static host. The live site is built from the repo root (`vercel.json`), which adds the
dashboard under `/app` and proxies `/api` to the Kavach server.

## The page, top to bottom

| # | Section | What happens |
|---|---|---|
| — | Loader | A shield outline traces itself while the models load, the saffron strap snaps across, and the hero fades in as the plates assemble |
| — | Hero | "A seatbelt for AI agents." over a titanium horizon. Attack packets bounce off the shell, and a live ticker counts the calls it checks and deflects |
| — | Myth | “Karna was born with armour. Your agent wasn’t.”, lit word by word as it scrolls past, while the shell flares open beside it |
| 01 | Problem | A stack of an unprotected agent's actions, landing one by one, with the ones it was told to do by something it read marked in saffron |
| 02 | Attack | A dark YatraKart booking page. An x-ray lens reveals the line hidden in the page's own colour, and the agent's status bar flips to "hijacked" the moment you find it |
| 03 | Heist | Pinned and scroll-scrubbed: the README's Goa bus heist as two run logs side by side, without and with Kavach |
| 04 | How it works | An animated diagram: tool calls travel from the agent into Kavach, the five checks tick, and each call is routed to runs, asks you, or stopped |
| 05 | Armour | Nine plates as cards, each with a chrome icon rendered in Blender and a real example of what it catches |
| 06 | Try it | A playground console with three demos running in the browser: the vault (secrets → `⟦PAN_1⟧` handles), consent bound to a real SHA-256 digest, and a hash-chained flight recorder you can tamper with |
| 07 | Results | Attack success 100% → 0% as a bar chart, counters, the OWASP Agentic Top 10 table, real-model results and honest limits, all from `project/evals/results/` |
| 08 | Developers | Agents SDK, MCP and Responses API snippets in a tabbed code window |
| 09 | AgentVerse '26 | The hackathon timeline with a live "day N of 31" marker, and the team |
| — | Finale | The shell opens and the badge rises over "Arm your agent.", then launch buttons, links and the footer |

Scroll is smoothed with Lenis and choreographed with GSAP ScrollTrigger. Phones get stacked layouts, an unpinned heist
and a vertical diagram, and `prefers-reduced-motion` turns the motion off.

## How it's built

```
blender/build_models.py   builds public/models/*.glb and public/poster.jpg (Blender 4.2+, headless)
blender/build_icons.py    renders the nine chrome icons in public/icons/ (Cycles, transparent, shadow catcher)
src/three/                the WebGL layer (three.js + postprocessing)
  Stage.ts                renderer, bloom/AgX/vignette, orbit rings, emblem, cursor raycast, adaptive DPR, canvas fade
  Armour.ts               the instanced plate shell: assembly, flare, cursor ripple, impact flashes (custom emissive)
  Core.ts                 the noise-displaced agent core and its light
  Particles.ts            dust, plus attack (red) and normal (white) tool-call packets that bounce or pass
  director.ts             scroll → scene keyframes; sections drop `data-scene` markers into the page
src/sections/             one file per section
src/components/           loader, nav, shield mark, icons and small UI pieces
src/lib/                  Lenis + GSAP setup, scroll reveals, pointer, scene stats, SHA-256 + canonical JSON, PII detectors
src/styles/               base.css (tokens, type, buttons, nav), sections.css (dark sections), light.css (the light sheet)
```

The 3D chunk is lazy-loaded. If WebGL is unavailable the page still works, with the Blender poster as the backdrop.

### Rebuilding the models and icons

```bash
npm run models                                                  # scale.glb + emblem.glb
blender -b -P blender/build_models.py -- public/models --poster /tmp/poster.png   # then convert to public/poster.jpg
npm run icons                                                   # nine chrome icons → public/icons/*.webp (needs cwebp)
```

`scale.glb` is one lamellar plate: a domed spade shape with a central spine and a rivet, hinged at its origin, hanging
along −Y and facing +Z. The site instances it. `emblem.glb` is the Kavach mark: the shield outline from the dashboard
favicon, extruded and bevelled, with a boolean-clipped saffron strap and a buckle frame. The icons are built from
primitives (a vault cube with a dial, a key with a hash-cut bit, chain links, a ₹ coin…) and rendered with the
Khronos PBR Neutral view so the saffron keeps its hue.

## Facts on the page

Numbers come from `project/README.md` and `project/evals/results/REPORT-scripted.md` (generated 2 Nov 2026). Event
details come from [the archived event notes](../docs/EVENT_NOTES.md). The playground runs entirely in the browser and only illustrates the ideas;
the real checks live in `project/kavach/`.
