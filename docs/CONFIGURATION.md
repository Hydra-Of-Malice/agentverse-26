# Configuration

The scripted demo needs no configuration or model credentials. For optional integrations, copy `project/.env.example` to `project/.env` in your editor and set the relevant variables. Do not copy credentials into frontend settings.

## How settings load

The Python server and evaluation commands load `project/.env` without replacing variables already set in the environment. Settings are read when the process starts. The MCP proxy reads its process environment and command-line flags; do not assume it loads `.env`.

Vite reads each web app's `.env` files at build or development-server startup. Variables prefixed `VITE_` are public browser configuration. Rebuild after changing a production browser setting.

Sources: [environment loader](../project/kavach/llm.py#L18), [server startup](../project/server/app.py#L30), [evaluation entry point](../project/evals/run_eval.py), [MCP entry point](../project/kavach/integrations/mcp_proxy.py#L102), [landing settings](../landing/src/config.ts#L6), [dashboard stream URL](../project/frontend/src/api.ts#L220).

## Server settings

| Variable | Default | What it does |
| --- | --- | --- |
| `HOST` | `127.0.0.1`; Docker sets `0.0.0.0` | API bind address |
| `PORT` | `8765` | API port |
| `KAVACH_POLICY` | `project/policy.yaml` | Policy file; relative overrides resolve from the process working directory |
| `KAVACH_DATA` | `project/data`; Docker sets `/data` | Audit, signing key, Telegram pairing and runtime evaluation files |
| `KAVACH_SECRET` | Generated private key persisted with audit logs | HMAC signing material; preserve the generated file or provide a stable private value |
| `KAVACH_OFFLINE` | `0` | `1` disables model calls even when credentials are present |
| `KAVACH_PUBLIC` | `0` | `1` is the public demo: visitors get the scripted agent, web approvals and a read-only policy; the operator token lifts those limits per caller |
| `KAVACH_OPERATOR_TOKEN` | Unset | Secret that unlocks the public demo for whoever presents it (`X-Kavach-Operator` header, `Authorization: Bearer`, or the dashboard's Operator button): live model agent, kill switch, policy edits, live evaluations, Telegram pairing code. Unset means nothing unlocks |
| `KAVACH_PUBLIC_MODEL_RUNS` | `0` | Live-model runs visitors may start per UTC day in the public demo when a key is set; `0` keeps them operator-only. A comparison counts two |
| `KAVACH_MODEL_DAILY_CALLS` | `2000` | Reviewer-judge calls allowed per UTC day across the server; past it the judge abstains and `GET /api/health` reports why. `0` removes the cap |
| `KAVACH_MAX_ACTIVE_RUNS` | `8`, minimum `2` | Running or approval-waiting runs allowed at once; comparison needs two slots |
| `KAVACH_CORS_ORIGINS` | Empty | Extra comma-separated browser origins allowed to read the API; local dashboard origins are already included |

Sources: [server configuration](../project/server/app.py#L30), [server bind](../project/server/app.py#L433), [gateway signing key](../project/kavach/gateway.py#L80), [generated key](../project/kavach/audit.py#L26), [Docker environment](../project/Dockerfile).

CORS does not authenticate callers. Persist `/data` when hosting the container, and keep `audit/.signing-key` with the logs. Runs, approvals and SSE history remain in memory even when files persist.

## Model settings

| Variable | Default | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Unset | Enables Claude for the reviewer judge and the live `claude` agent mode |
| `KAVACH_PROVIDER` | Automatic | `anthropic`, `azure` or `openai`; model features stay off if that one is not configured |
| `OPENAI_API_KEY` | Unset | Enables the OpenAI provider when neither Claude nor Azure is configured |
| `AZURE_OPENAI_ENDPOINT` | Unset | Azure resource endpoint; the client adds `/openai/v1/` when needed |
| `AZURE_OPENAI_API_KEY` | Unset | Azure credential; used with the endpoint |
| `KAVACH_MODEL` | `claude-haiku-5-5` with Claude, otherwise `gpt-5.6-sol` | Fallback model ID, or Azure deployment name |
| `KAVACH_JUDGE_MODEL` | `KAVACH_MODEL` | Reviewer override, for example `claude-opus-5-5` for the strongest votes |
| `KAVACH_AGENT_MODEL` | `KAVACH_MODEL` | Live agent override |
| `KAVACH_REASONING_EFFORT` | `low` | Reviewer reasoning effort; an empty value uses the provider default |

Sources: [example settings](../project/.env.example), [provider and model selection](../project/kavach/llm.py#L28).

Claude takes precedence, then Azure when both its endpoint and key are present, then OpenAI. With Claude, a declined reviewer call abstains; Opus, Sonnet 5.5 and Fable models first retry on the fallback model Anthropic recommends (Haiku has none). Claude prompts are cached: the fixed reviewer prompt, the agent's tools and instructions, and the conversation so far. `GET /api/health` reports `llm.tokens` (`input`, `cache_read`, `cache_write`, `output`) since the server started, so a growing `cache_read` shows the cache is hit. Model names must be available to your account; Azure values are deployment names. `GET /api/health` reports the provider, model IDs, the last probe error and today's call count against `KAVACH_MODEL_DAILY_CALLS`. Model calls can incur provider charges. Offline mode disables them; in public mode the reviewer judge runs for everyone while the live agent is limited to the operator and the visitor allowance.

## Telegram settings

| Variable | Default | What it does |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Unset | Enables the approval worker in every mode; in the public demo the pairing code is shown only to the operator |
| `TELEGRAM_CHAT_ID` | Unset | Optionally preselects the authorized chat instead of pairing |

Create a bot through Telegram's BotFather, set its token in the server environment, and restart. Open **Integrate** in the dashboard for the pairing code, then send `/start <code>` to the bot. Pairing persists in `KAVACH_DATA/telegram.json`.

Sources: [Telegram configuration and pairing](../project/kavach/integrations/telegram.py), [integration status API](../project/server/app.py#L230).

## Webhook settings

| Variable | Default | What it does |
| --- | --- | --- |
| `KAVACH_WEBHOOK_URL` | Unset | Enables alert webhooks; must be an `http` or `https` URL with a hostname, otherwise the server refuses to start |
| `KAVACH_WEBHOOK_FORMAT` | `json` | Message shape: `json` sends `{ event, run_id, ts, summary, data }`; `slack` sends `{ text }`; `discord` sends `{ content }` |
| `KAVACH_WEBHOOK_EVENTS` | All alert kinds | Comma-separated subset of `block`, `approval_requested`, `approval_resolved`, `injection_detected`, `audit_tamper`, `guard_changed`; unknown names are ignored with a warning, and an empty result falls back to all |

Kavach sends one POST per matching event. `block` is a `decision` event whose verdict is `block`; the other kinds
are the event types of the same name. Every request carries `Content-Type: application/json`, `X-Kavach-Event` (the
alert kind) and `X-Kavach-Signature: sha256=<hex HMAC-SHA256 of the request body with the Kavach signing secret>`,
so a receiver that knows `KAVACH_SECRET` (or the generated key) can verify the sender. Delivery makes up to three
attempts (waits of 0.5 s and 2 s between them) and then counts a failure; a 4xx or 5xx reply counts as a failed
attempt. The one-line summary comes from the deterministic read-back and findings, never from a model, and is cut at
280 characters. Webhooks run in public mode when configured; the status (`enabled`, `host`, `format`, `events`,
`sent`, `failed`, `last_error`) is in `GET /api/integrations` and on the dashboard's **Integrate** page. The receiver
URL itself is never shown, only its hostname.

Sources: [webhook alerter](../project/kavach/integrations/webhook.py), [example settings](../project/.env.example), [server startup](../project/server/app.py#L51).

## MCP settings

| Variable | Default | Equivalent flag |
| --- | --- | --- |
| `KAVACH_POLICY` | `policy.yaml` relative to the working directory | `--policy` |
| `KAVACH_TASK` | Empty | `--task`; the user's mandate |
| `KAVACH_AUDIT_DIR` | Unset | `--audit-dir`; enables file-backed audit storage |

The upstream command follows `--`. Policy and audit paths must be available to the proxy process. See the [developer integration examples](../project/README.md#put-kavach-in-front-of-your-own-agent).

Source: [MCP arguments](../project/kavach/integrations/mcp_proxy.py#L102).

## Browser settings

| App | Variable | Default | What it does |
| --- | --- | --- | --- |
| Landing | `VITE_DEMO_URL` | `http://localhost:5173` in development; `/app` in production | Dashboard launch destination |
| Dashboard | `VITE_STREAM_ORIGIN` | Same origin | API origin for the SSE stream; other HTTP calls use `/api` |

The landing example file points `VITE_DEMO_URL` at `http://localhost:8765`, where the standalone API serves the built dashboard. This overrides the development default above if copied into a Vite environment file. The checked-in Vercel build sets `VITE_STREAM_ORIGIN` to the Render API origin (`https://kavach-cv3e.onrender.com`) to avoid buffered stream chunks; that origin's `KAVACH_CORS_ORIGINS` lists the website domains.

Sources: [landing defaults](../landing/src/config.ts#L6), [landing example](../landing/.env.example), [dashboard client](../project/frontend/src/api.ts#L220), [Vercel build](../vercel.json).

## Command-line tools

| Command | What it does |
| --- | --- |
| `kavach-lint [path]` | Lints a policy file (default `policy.yaml` in the working directory). Prints one line per finding (`SEVERITY CODE file:line message`) and a count. Exit `1` when any finding is an `error`, `2` when the file is missing, otherwise `0`. Also runs as `python -m kavach.lint policy.yaml` |
| `python -m evals.run_eval --check --sarif PATH` | The security regression gate. `--check` writes no result files, prints attacks stopped, normal tasks blocked and failed runs, and exits `1` unless every attack is stopped with Kavach, no normal task is blocked and no run failed. `--sarif PATH` writes a SARIF 2.1.0 file whose results are the decisive rules of every stopped attack. `--out DIR` redirects `latest-*.json` and `REPORT-*.md`; `--agent`, `--only`, `--judge` and `--concurrency` are unchanged |
| `python -m evals.export_bench [path]` | Writes the scenario suite as `evals/results/kavach-bench.jsonl`, one line per scenario with the task, hidden instructions, tool-call plan and expected outcome |
| `kavach-mcp` | The MCP proxy; see [MCP settings](#mcp-settings) |

Run them from `project/` with `uv run --locked ...` so they use the locked dependencies. The CI workflow runs the gate
after the Python tests (`uv run --locked python -m evals.run_eval --check --sarif test-results/kavach-eval.sarif`),
lints the shipped policy, uploads the SARIF as an artifact, and also runs on a weekly schedule.

Sources: [policy linter](../project/kavach/lint.py), [evaluation entry point](../project/evals/run_eval.py), [benchmark export](../project/evals/export_bench.py), [script entry points](../project/pyproject.toml), [quality workflow](../.github/workflows/quality.yml).
