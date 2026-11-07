# Architecture

Kavach has a static landing page, a browser dashboard and one Python API process. The API runs synthetic travel scenarios through the same gateway exposed to Agents SDK, Responses API and MCP integrations. See the [library architecture](../project/docs/ARCHITECTURE.md) for individual controls and the [API contract](../project/docs/API.md) for endpoint details.

## The parts

```mermaid
flowchart LR
  subgraph browser["Browser"]
    landing["Landing page<br/>landing/"]
    dashboard["Dashboard<br/>project/frontend/"]
  end
  subgraph backend["One Python process"]
    api["HTTP and event stream<br/>project/server/app.py"]
    runner["Scenario runner<br/>project/demo/runner.py"]
    gate["Tool gateway<br/>project/kavach/gateway.py"]
    approvals["Approval queue<br/>project/kavach/approvals.py"]
    world["Synthetic travel tools<br/>project/demo/world.py"]
    audit["Flight recorder<br/>project/kavach/audit.py"]
  end
  files[("Persistent files<br/>KAVACH_DATA")]
  models["Optional models<br/>OpenAI or Azure OpenAI"]

  landing -- "Launch the agent" --> dashboard
  dashboard -- "HTTP requests" --> api
  api --> runner --> gate
  gate --> approvals
  api -- "Approve or deny" --> approvals
  gate --> world
  gate --> audit --> files
  api -. "Server-sent events" .-> dashboard
  runner -. "Live agent mode" .-> models
  gate -. "Reviewer enabled" .-> models
```

Sources: [landing links](../landing/src/config.ts#L6), [browser client](../project/frontend/src/api.ts), [HTTP server](../project/server/app.py#L39), [scenario runner](../project/demo/runner.py#L65), [gateway](../project/kavach/gateway.py#L79), [audit writer](../project/kavach/audit.py#L61).

The landing playground illustrates vault handles, consent digests and log chains inside the browser. It does not call the Python gateway. Dashboard mock mode is also a browser simulation; connected mode uses the API above.

Sources: [landing playground](../landing/src/sections/Playground.tsx), [dashboard mode selection](../project/frontend/src/api.ts#L103).

## Context

```mermaid
flowchart LR
  visitor["Visitor<br/>Browser"]
  client["Agent developer<br/>Agents SDK, Responses or MCP client"]
  web["Kavach web app<br/>Landing and dashboard"]
  api["Kavach API<br/>FastAPI"]
  library["Kavach library<br/>project/kavach/"]
  upstream["Developer's tools<br/>Function tools or MCP server"]
  models["Optional provider<br/>OpenAI or Azure OpenAI"]
  telegram["Optional phone approvals<br/>Telegram Bot API"]

  visitor --> web --> api --> library
  client --> library --> upstream
  api -. "Configured model calls" .-> models
  api -. "Configured bot worker" .-> telegram
```

Sources: [SDK adapter](../project/kavach/integrations/agents_sdk.py), [Responses loop](../project/kavach/integrations/responses_loop.py), [MCP proxy](../project/kavach/integrations/mcp_proxy.py), [model client](../project/kavach/llm.py#L28), [Telegram adapter](../project/kavach/integrations/telegram.py).

Dashed connections are optional integrations. Public mode forces models offline and disables the Telegram worker. The scripted demo uses local fake booking, mail and payment tools.

## Main request

Starting a protected run creates a run record before scheduling the scenario. The browser receives subsequent updates through the event stream.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant Web as Dashboard
  participant API as FastAPI
  participant Runner as Scenario runner
  participant Gate as Kavach gateway
  participant Queue as Approval queue
  participant Tool as Synthetic tool
  participant Audit as Audit log

  User->>Web: Start protected scenario
  Web->>API: POST /api/runs
  API-->>Web: Run record
  API->>Runner: Execute background task
  Runner->>Gate: Proposed tool and arguments
  Gate->>Gate: Apply policy, provenance, egress and spend checks
  opt Needs approval
    Gate->>Queue: Create approval and wait
    API-->>Web: Approval event through SSE
    User->>Web: Read action and approve or deny
    Web->>API: POST /api/approvals/id
    API->>Queue: Resolve approval
    Queue-->>Gate: Approval result
  end
  alt Allowed or approved
    Gate->>Gate: Validate release and permitted disclosure
    Gate->>Tool: Execute checked arguments
    Tool-->>Gate: Result
    Gate->>Gate: Scan output before returning to agent
  else Blocked or denied
    Gate-->>Runner: Refusal with findings
  end
  Gate->>Audit: Record decisions and execution events
  API-->>Web: Run updates through SSE
```

Sources: [run and approval routes](../project/server/app.py#L160), [runner execution](../project/demo/runner.py#L111), [guarded call](../project/kavach/gateway.py#L242), [approval queue](../project/kavach/approvals.py), [event stream](../project/server/app.py#L196).

The guard also writes audit events while it checks and resolves approvals. The final audit arrow summarizes those writes. Spend holds are local reservations; real payment executors need provider idempotency and reconciliation.

## Stored state

There is no database. The following are files and in-memory records, not relational tables.

| State | Location | Survives API restart? |
| --- | --- | --- |
| Protected audit entries | `KAVACH_DATA/audit/{run_id}.jsonl` | Yes, with persistent storage |
| Generated signing key | `KAVACH_DATA/audit/.signing-key` | Yes; preserve it with the logs |
| Telegram pairing | `KAVACH_DATA/telegram.json` | Yes, when Telegram is configured |
| Dashboard evaluation reports | `KAVACH_DATA/evals/` | Yes, with persistent storage |
| Policy | `KAVACH_POLICY`, default `project/policy.yaml` | Yes, if its file is persisted |
| Runs, decisions, approvals and SSE history | API process memory | No |
| Vault, disclosure ledger and delegated spend | API process memory | No |

Sources: [server paths and API contract](../project/docs/API.md#modes-and-state), [signing-key storage](../project/kavach/audit.py#L26), [gateway state](../project/kavach/gateway.py#L79).

## Deployment

```mermaid
flowchart LR
  browser["Browser<br/>kavach.pallabdas.me"]
  vercel["Vercel<br/>landing/dist and dashboard under /app"]
  api["Lightsail container<br/>One FastAPI process"]
  disk[("Mounted storage<br/>/data")]
  render["Alternative host<br/>Render Docker blueprint"]

  browser -- "Pages and HTTP API proxy" --> vercel
  vercel -- "/api and /demo-site" --> api
  browser -. "Direct /api/stream" .-> api
  api --> disk
  browser -. "Alternative deployment" .-> render
```

Sources: [Vercel build and rewrites](../vercel.json), [Lightsail deployment](../project/deploy/aws-lightsail.sh), [container image](../project/Dockerfile), [Render blueprint](../render.yaml), [stream URL](../project/frontend/src/api.ts#L220).

The diagram records the checked-in hosting configuration. It does not establish the currently deployed revision. Render is an alternative deployment, not another service required by Lightsail. Its blueprint does not provision persistent storage.

## Boundaries

- Run one API worker. There is no coordination or durable recovery for live runs and approvals.
- The HTTP API has no user authentication or per-user isolation. Public mode is a shared synthetic demo.
- The SDK wrapper covers function tools; hosted SDK tools need their own integration.
- The MCP proxy scans text and serialized structured output. It does not preserve native image or audio results.
- Real computer-use automation is not implemented. The browser suite tests the app's own journeys.

Sources: [API state and authentication](../project/docs/API.md#modes-and-state), [integration limits](../project/docs/DELIVERABLES.md#features-outside-the-shipped-demo), [threat model](../project/docs/THREAT_MODEL.md#residual-risks).
