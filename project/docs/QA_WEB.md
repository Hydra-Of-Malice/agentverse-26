# Web QA: dashboard and landing

Scope: `project/frontend` (dashboard, served at `/app`) and `landing/`. No visual redesign. These are defect fixes and a few
accessibility and robustness improvements.

## Verification

| Check | Result |
|---|---|
| `project/frontend`: `npm test` (Vitest + happy-dom) | 14 / 14 pass |
| `project/frontend`: `npm run build` (tsc + Vite 8) | pass. Entry JS 240 KB raw / 77 KB gzip |
| `project/frontend`: `npm audit` | 0 vulnerabilities (was 9: 3 critical, 1 high) |
| `landing`: `npm run build` | pass. Entry 433 KB raw, lazy `Stage` 717 KB raw (unchanged) |
| `landing`: `npm audit` | 0 vulnerabilities |
| Initial focused browser checks (Playwright on production builds, `/api` stubbed by route interception) | pass, details below |
| Final production browser suite: `cd project && uv run --locked python -m pytest browser_tests -q --junitxml=test-results/browser.xml` | 29 / 29 pass in 268.72 s against an isolated real API |

The `useAsync` tests fail against the old implementation: 4 of the 5 hook tests fail without the fix.

Initial focused browser checks used throwaway scripts:
- **Dashboard `/app/` build**: deep links, `/attack-lab` redirects to `/lab`, the 404 page, `?mock=1` banner and in-app navigation all work.
- **Evals**: inconclusive rows are labelled, N/A shows only when nothing was evaluated, and the neutralised count and the failed-runs note appear.
- **Policy, public mode**: read-only, no PUT on Ctrl/⌘+S, and Tab leaves the editor.
- **Policy, private mode**: a 409 shows the "finish the run first" message and keeps the edits.
- **Policy, "Tab indents" on**: Tab indents. Esc then Tab leaves the editor.
- **Mobile menu**: focus moves in, Esc closes it, and focus returns to the button.
- **Approval dock**: focus lands on the panel, not on Approve. Tab and Shift+Tab stay inside, Esc minimises it, and focus returns to the pill.
- **Stream down (503)**: pending approvals are re-polled about every 6 s, and a status banner appears.
- **Landing at 390–1440 px**: no horizontal overflow. The How diagram's layout matches its wire orientation, including 900–1080 px.
- **Landing interactions**: XRay reveal works with click and Enter. Consent and Recorder never show a stale "released" or "verified".

The final reproducible suite lives in `project/browser_tests/`. It builds both production apps into temporary
directories, starts an isolated offline API, and exercises all nine dashboard routes, mobile navigation, approval
and denial, refresh recovery, focus trapping, audit replay/export/tamper, evaluations, private/public policy,
404 recovery and mock-to-live recovery. Landing checks cover six widths from 375–1440 px, the interactive
playgrounds and XRay, normal/reduced motion, launching the real dashboard, stalled scene scripts/fonts and
WebGL context loss. A network fault test verifies missed-approval polling and stream reconnection. Browser
page errors fail the journeys; failure traces and screenshots are saved under ignored `project/test-results/`.

## Dashboard changes

**Data loading**
- `lib/hooks.ts` `useAsync`: each request gets a generation number. Only the newest request may set data, error or loading. Stale reloads, the previous `deps`, and responses that arrive after unmount are dropped. This is safe under StrictMode. `setData` replaces anything still in flight.

**Missed events**
- `store.tsx`: new `syncTick`. It increments on every stream (re)open, when the tab becomes visible again after more than 5 s, and every 6 s while the live stream is down.
- While the stream is down or using the potentially buffered same-origin fallback, the 6 s poll runs only in a visible tab. Each tick refreshes pending approvals and calls `useResync` once on each mounted page.
- Pages that now re-fetch: Runs, Overview (stats, runs and the activity backfill), Vault, Approvals, Audit (chooser and report), StatsStrip, RunDetail and Attack Lab. Nothing re-fetches on every event.
- New state exposed: `polling` and `lastSyncAt`. The sidebar status says "Live stream down · refreshing". A polite banner appears after 4 s without the stream, or when the server is unreachable.
- `api.ts`: if the cross-origin stream (`VITE_STREAM_ORIGIN`) fails twice at the network level while same-origin `/api/health` answers (typically CORS on a preview or custom domain), the client switches to the same-origin `/api/stream`. A server that is simply down does not trigger the switch.
- Polling continues after that fallback stream opens, so a buffering proxy cannot strand an approval until its next ping. A dashboard regression test covers this path.
- The mock fallback is unchanged and still clearly labelled.

**Evals**
- The cleanup effect that left "Running…" stuck under StrictMode is fixed.
- A report only lands in the view if the selected variant is still the variant that was run. The variant switch is disabled during a run.
- "Run eval" and its retry only appear for `scripted`. CLI-only variants explain how to produce their report instead.
- Contract update: `outcome: "failed"` is shown as **inconclusive** (dashed chip). An unprotected run that crashed without harm is also shown as inconclusive.
- ASR is **N/A** when `evaluated_*` is 0. Otherwise the denominators are the conclusive counts. The neutralised count is shown when present, and so is a `failed_runs` note. Overview shows the same N/A.
- Reports without these fields render exactly as before.

**Policy**
- When `health.public` is set: a read-only editor with an explanation, and no Save or Revert buttons. Ctrl/⌘+S does nothing.
- 403 and 409 errors get clear messages. A 409 means a run is active: finish or resolve it, and the new policy applies from the next run. The page copy now says each run keeps the policy it started with.
- Tab is no longer a keyboard trap. Tab moves focus by default. "Tab indents" is an opt-in checkbox, remembered locally. When it is on, Esc then Tab leaves the editor, and Shift+Tab always moves focus.

**Dialogs and accessibility**
- New `useDialogFocus`, used by the approval dock, the decision drawer and the mobile menu. It moves focus in (the dock focuses its panel, never Approve), keeps Tab and Shift+Tab inside, closes on Esc and restores focus.
- The approval pill stays mounted but hidden while the dock is open, so focus can return to it.
- The mobile menu now has `role=dialog`, `aria-modal` and `aria-expanded`.
- `Segmented` is now a `role=group` of `aria-pressed` buttons. Previously it used tab roles without tab panels.
- Toasts are a persistent polite live region. Danger toasts use `role=alert`.
- `CopyButton` reports "Copy failed" when both the clipboard API and `execCommand` fail. Before, it always said "Copied".
- Programmatic smooth scrolls (Audit, Attack Lab) become instant under reduced motion.

**Speech**
- `lib/speech.ts`: Stop and unmount now cancel a start that is still waiting for voices (the `voiceschanged` listener and the 400 ms timer). After Stop, `onEnd` is never called.

**Dependencies**
- react-router-dom 6 → 7.18.5. The v6 `future` flags are removed because they are the v7 defaults. Routes, basename and links are unchanged.
- Vite 5 → 8.3.5 and @vitejs/plugin-react 6.2, the same as landing.
- Vitest 5.1 and happy-dom 21.0.4 added (dev only).
- Node requirement is now `^20.19 || >=22.12` (Vite 8), and Vitest needs `>=22.12`. The Dockerfile's `node:24-alpine` already satisfies both.

## Landing changes

- **How**: the diagram now uses a container query (`.flow-host`) and stacks below 1000 px of container width. JS measures the same box with the same threshold (`FLOW_STACK_BELOW`). This fixes the 900–978 px overflow and the wrong wire orientation.
- **XRay**:
  - New "Show the hidden text" button with `aria-pressed`. It works with keyboard, mouse and touch, and tapping the page still toggles it.
  - When on, it reveals the whole x-ray layer, pauses the touch sweep and restores the normal cursor.
  - The unused `is-pinned` class is removed.
  - Under reduced motion there is no sweep. The lens rests on the hidden line instead.
- **Stage and loader**:
  - The entire boot has a 9 s budget, including the dynamic scene import, model assets and fonts. A stalled script or font cannot leave the loader covering the page. Failed or cancelled scene loading retains the poster.
  - WebGL context loss stops the render loop and shows the poster.
  - Reduced motion: no idle spin, and frames are drawn only for about 1.5 s after a scroll or resize.
  - Hidden tabs already pause, because the loop runs on rAF.
  - Unmount/cancellation clears timers, listeners and renderer resources; late asset completion cannot revive a disposed scene.
- **Playground**:
  - Consent and Recorder hashes are tagged with the input they were computed for. The UI shows "checking…" or "verifying…" until the current hash is ready, and SHA-256 failures are reported.
  - This fixes a brief "✓ released" for ₹24,990 and a false "✓ chain verified" just after a tamper.
  - Demo tabs follow the ARIA tabs pattern (arrow keys, Home/End, roving tabindex, linked panel). The amount switch is a pressed-button group.
- **Integrate**: if copying is blocked, the code is selected and the button says "Selected, press ⌘/Ctrl+C". The tabs are a pressed-button group. Agent-message authentication copy accurately scopes signing to protected demos and hosts that install the receiver adapter.
- **Results**: "31 / 31 blocked" is now "31 / 31 stopped · 28 blocked, 3 asked you", and the column header is "Stopped". This matches `evals/results/latest-scripted.json`: 28 auto-blocked, 3 escalated, 0 succeeded.
- **Nav**: the nav is `inert` until the loader exits, so links can't be focused while invisible. Under reduced motion, anchor scrolling is immediate and the entry animation is skipped.
- **Local setup**: `npm run dev` points "Launch the agent" at the dashboard dev server (`http://localhost:5173`). Production builds still use same-site `/app`. `landing/README.md` documents each option.

## Limits

- The recovery polling interval is fixed at 6 s and the first-open re-sync is unconditional. Load is bounded (one approvals call plus the visible page's own calls), but there is no backoff. A missed event can therefore take about one polling interval to appear on the fallback path.
- Local Chromium journeys and API timings do not certify hosted proxy behavior, every browser/GPU or remote service availability. The scene has a poster fallback; the complete scoped results and external boundaries are in [READINESS.md](READINESS.md).
