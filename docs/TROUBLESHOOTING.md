# Troubleshooting

These fixes follow the checked-in build scripts and API behavior. Start commands at the repository root unless the example says otherwise.

## The API runs but the dashboard does not appear

The standalone server serves files from `project/frontend/dist`. Build the dashboard first:

```sh
npm --prefix project/frontend ci
npm --prefix project/frontend run build
```

Then run `uv run --locked python -m server.app` from `project/` and open `http://localhost:8765`.

Sources: [dashboard build script](../project/frontend/package.json), [static-file handler](../project/server/app.py#L420).

## The frontend cannot reach the local API

The dashboard development server runs on port 5173 and proxies `/api` and `/demo-site` to port 8765. Run the Python server as well. If you change its port, update the Vite proxy target before restarting the dashboard dev server.

The dashboard can fall back to browser mock data when the API is unavailable. To leave a deliberately selected mock session, open `http://localhost:5173/?mock=0` and reload after the API is available.

Sources: [Vite proxy](../project/frontend/vite.config.ts), [mode selection](../project/frontend/src/api.ts#L103).

## The landing page opens a missing dashboard

The landing development server uses port 5180 and launches the dashboard on port 5173 by default. Run both web apps and the API for a connected development session. To launch the API's built dashboard instead, set `VITE_DEMO_URL=http://localhost:8765` in a landing environment file and restart Vite.

A production landing build expects `/app` on the same host. A standalone `vite preview` does not add the dashboard there. The root Vercel build copies the dashboard into that path.

Sources: [landing link configuration](../landing/src/config.ts#L6), [Vercel build](../vercel.json).

## A build fails on an older Node.js release

Use Node.js 24 LTS, then rerun `npm ci` in the relevant app. CI builds both apps with Node 24. Use Python 3.12 with the documented `uv sync --locked --all-extras --python 3.12` setup.

Sources: [CI versions](../.github/workflows/quality.yml), [dashboard dependencies](../project/frontend/package.json), [landing dependencies](../landing/package.json).

## Live agent mode is unavailable

Check `http://localhost:8765/api/health`. Without a working provider, the server rejects `agent_mode=openai`. Confirm the relevant variable names in [Configuration](CONFIGURATION.md), the model or deployment IDs, and restart after changing the environment. Public mode always disables model calls; offline mode disables them even when keys are set.

The startup probe tests the reviewer model. A successful probe does not establish access to a separate live-agent model.

Sources: [mode validation](../project/server/app.py#L120), [model probe](../project/kavach/llm.py#L88), [model settings](../project/.env.example).

## An action is waiting or new runs return HTTP 429

Open **Approvals** and resolve the pending action after reading its payee, amount and findings. Approval expiry also ends the wait. Running and approval-waiting scenarios count toward `KAVACH_MAX_ACTIVE_RUNS`; comparison needs two free slots.

Sources: [admission limit](../project/server/app.py#L137), [approval queue](../project/kavach/approvals.py).

## Hosted run updates arrive late

The root deployment sends SSE directly to the API because proxy buffering delays small chunks. Set the dashboard's `VITE_STREAM_ORIGIN` at build time and include the website origin in the API's `KAVACH_CORS_ORIGINS`. Rebuild the dashboard and restart the API after changing their respective settings.

Sources: [stream client](../project/frontend/src/api.ts#L220), [CORS setup](../project/server/app.py#L70), [Vercel configuration](../vercel.json).

## Audit verification fails after a restart

Preserve both audit logs and their signing key. When no explicit `KAVACH_SECRET` is set, the key lives at `KAVACH_DATA/audit/.signing-key`. Replacing that key or changing the configured secret invalidates existing signatures. Verification also rejects a damaged chain; do not rewrite logs to hide the failure.

Live runs and approvals do not survive an API restart. Persistent audit files remain addressable by run ID, but their in-memory run metadata is not recovered.

Sources: [key storage](../project/kavach/audit.py#L26), [verification](../project/kavach/audit.py#L116), [state contract](../project/docs/API.md#modes-and-state).

## Chromium journeys fail before a page opens

From `project/`, install the browser before running the suite:

```sh
uv run --locked python -m playwright install chromium
uv run --locked python -m pytest browser_tests -q
```

On Linux use `playwright install --with-deps chromium` for system dependencies. The API fixture uses a listening file descriptor, so this suite requires macOS or Linux. Failure screenshots and traces are saved under `project/test-results/`.

Sources: [browser fixture](../project/browser_tests/conftest.py), [CI browser setup](../.github/workflows/quality.yml).
