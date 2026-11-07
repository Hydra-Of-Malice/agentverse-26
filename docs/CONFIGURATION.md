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
| `KAVACH_PUBLIC` | `0` | `1` forces offline mode, disables Telegram and makes policy read-only; web approvals still work |
| `KAVACH_MAX_ACTIVE_RUNS` | `8`, minimum `2` | Running or approval-waiting runs allowed at once; comparison needs two slots |
| `KAVACH_CORS_ORIGINS` | Empty | Extra comma-separated browser origins allowed to read the API; local dashboard origins are already included |

Sources: [server configuration](../project/server/app.py#L30), [server bind](../project/server/app.py#L433), [gateway signing key](../project/kavach/gateway.py#L80), [generated key](../project/kavach/audit.py#L26), [Docker environment](../project/Dockerfile).

CORS does not authenticate callers. Persist `/data` when hosting the container, and keep `audit/.signing-key` with the logs. Runs, approvals and SSE history remain in memory even when files persist.

## Model settings

| Variable | Default | What it does |
| --- | --- | --- |
| `OPENAI_API_KEY` | Unset | Enables the OpenAI provider when Azure is not fully configured |
| `AZURE_OPENAI_ENDPOINT` | Unset | Azure resource endpoint; the client adds `/openai/v1/` when needed |
| `AZURE_OPENAI_API_KEY` | Unset | Azure credential; used with the endpoint |
| `KAVACH_MODEL` | `gpt-5.6-sol` | Fallback model ID, or Azure deployment name |
| `KAVACH_JUDGE_MODEL` | `KAVACH_MODEL` | Reviewer override; `.env.example` sets `gpt-5.6-sol` |
| `KAVACH_AGENT_MODEL` | `KAVACH_MODEL` | Live agent override; `.env.example` sets `gpt-6.1-sol` |
| `KAVACH_REASONING_EFFORT` | `low` | Reviewer reasoning effort; an empty value uses the provider default |

Sources: [example settings](../project/.env.example), [provider and model selection](../project/kavach/llm.py#L28).

Azure takes precedence when both its endpoint and key are present. Model names must be available to your account; Azure values are deployment names. `GET /api/health` reports the provider, model IDs and the last probe error. Model calls can incur provider charges. Public or offline mode disables them.

## Telegram settings

| Variable | Default | What it does |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Unset | Enables the approval worker outside public mode |
| `TELEGRAM_CHAT_ID` | Unset | Optionally preselects the authorized chat instead of pairing |

Create a bot through Telegram's BotFather, set its token in the server environment, and restart. Open **Integrate** in the dashboard for the pairing code, then send `/start <code>` to the bot. Pairing persists in `KAVACH_DATA/telegram.json`.

Sources: [Telegram configuration and pairing](../project/kavach/integrations/telegram.py), [integration status API](../project/server/app.py#L230).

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

The landing example file points `VITE_DEMO_URL` at `http://localhost:8765`, where the standalone API serves the built dashboard. This overrides the development default above if copied into a Vite environment file. The checked-in Vercel build sets `VITE_STREAM_ORIGIN` to the Lightsail API origin to avoid buffered stream chunks.

Sources: [landing defaults](../landing/src/config.ts#L6), [landing example](../landing/.env.example), [dashboard client](../project/frontend/src/api.ts#L220), [Vercel build](../vercel.json).
