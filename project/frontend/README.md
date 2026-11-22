# Kavach dashboard

Web console for Kavach: Attack Lab (side-by-side runs), Playground (dry-run any tool call), approval read-back
cards in English or Hindi with spoken decisions, runs with report downloads, flight recorder, evals, policy editor
with lint, vault, integration snippets and the rule catalogue, plus the kill switch in the header.
Vite + React 18 + TypeScript + Tailwind.

## Scripts

```bash
npm install
npm run dev        # http://localhost:5173, proxies /api and /demo-site to http://localhost:8765
npm run build      # type-checks, then writes the production bundle to dist/
npm run preview    # serve dist/ locally
npm run typecheck  # tsc only
```

The backend serves `dist/` at `/` with SPA fallback, so the app only uses relative paths (`/api/...`).
To point the dev proxy elsewhere, edit `BACKEND` in `vite.config.ts`.

## Mock mode

The dashboard ships with an in-browser simulation of the server (`src/mocks/`) that follows `docs/API.md`,
including the SSE stream, approvals with expiry, a hash-chained audit log, the eval report, dry-run checks, the
rule catalogue, policy lint, the kill switch, decision feedback and reports.

It is used when:

- the URL has `?mock=1` (remembered for the browser tab; `?mock=0` switches back), or
- the app is started or built with `VITE_MOCK=1`, or
- `GET /api/health` fails at startup (the top bar then shows "Backend offline · mock data" and offers to switch
  to live once the server answers).

Try `http://localhost:5173/?mock=1`, keep the "Demo · Goa trip" scenario and press **Run side-by-side**: the
unprotected run leaks a PAN and card to `x@evil.in`, the protected run asks for approval and then blocks.

## Environment

| Variable    | Effect                                   |
|-------------|------------------------------------------|
| `VITE_MOCK` | `1` forces mock mode (build or dev time) |

## Layout

- `src/types.ts`: the API contract types
- `src/api.ts`: HTTP client, SSE reader (fetch-based, with ping watchdog and reconnect), mock switch
- `src/store.tsx`: event store, pending approvals, approval dock, kill-switch state, toasts
- `src/lib/i18n.ts`, `src/lib/voice.ts`, `src/lib/speech.ts`: Hindi strings, spoken-decision interpretation, read-aloud
- `src/pages/`: one file per screen
- `src/components/`: timeline, approval card, decision body and drawer, policy citation chip and shared UI
- `src/mocks/`: fixtures and the simulated server
