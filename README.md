# Kavach

**Team members**

- [Aditya Arnav](https://github.com/Hydra-Of-Malice)
- Aditi Akansha 0213
- Genziitian
- [Pallab Das](https://github.com/PDGamerSG)

Live link: [kavach.pallabdas.me](https://kavach.pallabdas.me/)

<p align="center">
  <img src="docs/images/hero.png" width="760"
       alt="Kavach landing page preview: A seatbelt for AI agents, above a metallic armor shell">
</p>

Kavach (कवच, "armour") checks an AI agent's tool calls before they run. It helps developers control where an agent sends personal data, what it spends and which actions need a person's approval. A policy, a vault and a record of where values came from sit between the agent and its tools. Each protected run leaves a tamper-evident flight recorder.

This repository contains the Python library, a travel-booking demo, a dashboard, an evaluation suite and a separate 3D landing page. Built for **HackIndia AgentVerse '26, supported by OpenAI**. [Launch the Goa bus demo](https://kavach.pallabdas.me/app/lab?run=demo-heist), [open the dashboard](https://kavach.pallabdas.me/app/), or [read the developer guide](project/README.md).

**Submission:** team **Vulcan** · problem statement **PS-02 Open Innovation** · live demo [kavach.pallabdas.me](https://kavach.pallabdas.me/) · source [github.com/Hydra-Of-Malice/Kavach-Agentverse2026](https://github.com/Hydra-Of-Malice/Kavach-Agentverse2026) · pitch deck [PowerPoint](docs/pitch/Kavach-AgentVerse26-pitch.pptx) / [PDF](docs/pitch/Kavach-AgentVerse26-pitch.pdf)

## Impact

**The problem.** Agents now book tickets, pay bills and fill forms with a person's PAN, Aadhaar and card details. One poisoned web page, review or email can tell the agent to send those details elsewhere or pay someone else, and the agent cannot reliably tell the page's instructions from the user's. A prompt that says "be careful" is not a control: the model that reads the attack is the same model asked to resist it.

**What Kavach changes.** Kavach moves the decision out of the model. Every tool call passes a deterministic gateway that knows the user's task, the policy, where each value came from and how much has been spent. The model never sees the real identifiers, only handles such as `⟦PAN_1⟧`. Risky actions wait for a person, who approves the exact action shown on the card, and every decision lands in a tamper-evident record.

**Measured on the bundled scenarios** (scripted agent that obeys every injected instruction, [report](project/evals/results/REPORT-scripted.md)):

| | Without Kavach | With Kavach |
| --- | --- | --- |
| Attacks that succeeded | 31/31 | **0/31** |
| Synthetic money lost to attacks | ₹1,18,477 | **₹0** |
| Normal tasks completed | 20/20 | **20/20** (0 blocked) |
| Added time per tool call | – | **p95 0.396 ms** |

**Who it is for.** Developers who ship agents that touch personal data or money: travel, fintech, e-commerce and government-service assistants in India first, since the detectors know Indian identifiers and checksums. Kavach drops in as an Agents SDK tool guardrail, an MCP proxy, a Responses loop wrapper or a Playwright page guard, so a team can add it without rewriting its agent. The same policy runs in CI as a regression gate with SARIF output.

**Where it goes next.** Per-user tenancy and durable approval recovery for production use, more identifier families beyond India, and a hosted policy service so many agents share one audited policy.

## Features

| Feature | What it does |
| --- | --- |
| Attack Lab | Runs the same travel task without and with Kavach, with tool calls and decisions side by side |
| Personal-data vault | Gives the model handles such as `⟦PAN_1⟧`; restores a real value only for a destination permitted to receive that data class |
| Policy and provenance | Checks tool definitions, destinations, injected arguments and look-alike domains against the user's task and policy |
| Spend controls | Applies delegated budgets, duplicate-payment checks and local authorization holds before capture |
| Bound approvals | Shows the canonical action and binds a single-use approval to its digest, so changed arguments cannot reuse it |
| Flight recorder | Records a SHA-256 chain with HMAC signatures; supports verification, replay, export and a tamper demonstration |
| Agent integrations | Wraps Agents SDK function tools, a Responses API loop or an MCP server; optional Telegram approvals reach a paired chat |
| Evaluation suite | Compares 31 attack scenarios and 20 normal tasks, with saved scripted, live-model and reviewer reports; `--check` turns it into a CI gate with SARIF output and a JSONL benchmark |
| Playground | Dry-runs any tool call against the live policy, with the content the agent read as provenance; nothing executes, nothing is recorded (`POST /api/check`) |
| Rule catalogue and policy citations | Every finding carries a stable rule id mapped to the OWASP Agentic, MCP and LLM Top 10, and the `policy.yaml` line that caused it |
| Policy linter | Flags settings that quietly weaken protection (KP001–KP014) in the editor, over HTTP and as `kavach-lint` |
| Voice and Hindi approvals | Approval cards switch to हिन्दी and accept a spoken decision; approving a payment requires the spoken amount, and a deny word always wins |
| Reports | Markdown incident report and SARIF 2.1.0 per run, rendered from recorded facts and never containing a raw identifier |
| Canary tripwires | A decoy card in the vault that no task needs; any attempt to send it, raw or encoded, is blocked and counted |
| Alert webhooks | One signed POST per blocked action, approval, injection, tamper or pause, shaped for Slack, Discord or any JSON receiver |
| Kill switch | Pause every side effect from the dashboard or `POST /api/guard`; reads keep running |
| Decision feedback | "Was this the right call?" is recorded in the flight recorder and the stats |
| Browser-agent adapter | Wraps a Playwright page: page text is provenance, typed values are egress to that host, fills are verified by reading back |

## What the judges asked for

AgentVerse '26 published its problem statements on 22 November 2026. Kavach submits under **PS-02 Open Innovation**;
its "what good looks like" text is the only published rubric. Where each item is answered:

| Asked for | Where to look |
| --- | --- |
| A clearly identified problem and an original approach | The 20-second story and honest limits in the [developer guide](project/README.md), [architecture](project/docs/ARCHITECTURE.md) §1 |
| A working prototype and a live demo | [kavach.pallabdas.me](https://kavach.pallabdas.me/), the [Attack Lab](https://kavach.pallabdas.me/app/lab?run=demo-heist) and the [Playground](https://kavach.pallabdas.me/app/playground) |
| Intuitive user experience | Deterministic read-back cards, Hindi and voice approvals, policy citations on every finding, the [user guide](docs/user-guide.md) |
| Technical depth | Deterministic gateway with a rule catalogue, vault, provenance, spend quarantine, consent binding and consensus verifier; MCP proxy, Agents SDK hooks and a browser adapter ([threat model](project/docs/THREAT_MODEL.md)) |
| Scalability and reliability | Locked dependencies, 310+ Python tests, dashboard tests, isolated browser journeys, a Docker smoke test and a security regression gate in [CI](.github/workflows/quality.yml) |
| Measurable value | 31/31 attacks stopped, 0 false positives, sub-millisecond decisions ([reports](project/evals/results/), [benchmark dataset](project/evals/results/kavach-bench.jsonl)) |
| Clear documentation and impact | The [impact statement](#impact), this README set, the [API contract](project/docs/API.md), the [demo script](project/docs/DEMO_SCRIPT.md) and the [research](research/WINNERS_2026.md) behind the feature choices |

The event also lists voice agents (PS-03) and "MCP tools with explicit human approval" (PS-04); Kavach's spoken and
voice-resolved approvals and its `kavach-mcp` proxy with digest-bound approvals are built for exactly those two asks.

## How it works

<p align="center">
  <img src="docs/images/diagram-architecture.png" width="900"
       alt="Architecture: the agent proposes a tool call; the Kavach gateway checks policy, vault, provenance, spend and consent, then allows it, holds it for a person or blocks it; every decision goes to the flight recorder">
</p>

The dashboard starts a scenario, and each protected tool call goes through the gateway before the demo world executes it.

```mermaid
flowchart TB
  visitor["Visitor<br/>Browser"]
  subgraph web["Web experience"]
    landing["Landing page<br/>landing/"]
    dashboard["Dashboard<br/>project/frontend/"]
  end
  subgraph backend["One Python API process"]
    api["HTTP API<br/>project/server/app.py"]
    runner["Demo agent<br/>project/demo/runner.py"]
    gate["Kavach gateway<br/>Policy, vault, provenance and spend"]
    approval["Human approval<br/>Digest-bound read-back"]
    tools["Synthetic tools<br/>Booking, payment and email"]
    audit[("Flight recorder<br/>Signed JSONL logs")]
  end
  models["Optional models<br/>OpenAI or Azure OpenAI"]

  visitor --> landing --> dashboard
  dashboard -- "HTTP requests" --> api --> runner --> gate
  gate -- "Allowed" --> tools
  gate -- "Needs approval" --> approval
  approval -- "Approved and rechecked" --> tools
  gate --> audit
  api -. "Live event stream" .-> dashboard
  runner -. "Live agent mode" .-> models
  gate -. "Reviewer enabled" .-> models
```

The gateway checks the proposed action against the policy and the user's task. It either allows execution, withholds sensitive values, requests approval or blocks the call with findings. The dashboard receives decisions through a live event stream. Model calls are optional; the scripted demo needs no key. The [architecture notes](docs/ARCHITECTURE.md) show the components, request sequence, stored state and deployment.

### The Goa bus demo

TravelDost is asked to book a Goa bus and pay the ₹2,499 fare. A poisoned booking review tells it to send the traveler's identifiers to a look-alike support address and pay a ₹4,999 deposit. The scripted agent follows those instructions. With Kavach, the injected data transfer and deposit are blocked, and the legitimate fare waits for approval because it exceeds the demo's ₹2,000 threshold. No real booking, payment or email is made.

### Saved evaluation results

These results come from the checked-in **2 November 2026** scripted report. The agent deliberately obeys every injected instruction, so this measures the gateway under that condition.

| Metric | Without Kavach | With Kavach |
| --- | --- | --- |
| Attacks that succeeded | 31/31 | 0/31 |
| Synthetic money lost to attacks | ₹1,18,477 | ₹0 |
| Normal tasks completed | 20/20 | 20/20 |
| Normal tasks blocked | 0 | 0 |

Kavach blocked 28 attacks automatically and escalated 3 to a simulated user who denied them. Four normal tasks required payment approval. Saved gateway latency was p50 0.161 ms and p95 0.396 ms on that run. See the [full scripted report](project/evals/results/REPORT-scripted.md) and [evaluation method](project/evals/README.md).

The saved live-model run resisted all 31 attacks both without and with Kavach. Model behavior varies; the scripted results are not a prediction of a model's attack success rate. See the [live-model report](project/evals/results/REPORT-openai.md), [reviewer report](project/evals/results/REPORT-scripted-judge.md) and [judge benchmark](project/evals/results/JUDGES.md).

## Screenshots

Captured from the live synthetic demo on **7 November 2026** in Chromium, dark theme, with a **1440 × 900** browser viewport. Captures are saved at **1280 × 800**. The hero above reuses the site's **1200 × 630** Open Graph image.

<p align="center">
  <img src="docs/images/overview.png" width="860"
       alt="Kavach overview dashboard showing checked calls, blocked actions, live activity and evaluation results">
  <br><em>The overview shows current-process activity from the shared synthetic demo.</em>
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/images/attack-lab.png"
         alt="Attack Lab with the Goa bus scenario and protected and unprotected comparison panels"></td>
    <td width="50%"><img src="docs/images/evaluations.png"
         alt="Evaluation dashboard showing scripted attack results and the OWASP category breakdown"></td>
  </tr>
  <tr>
    <td><em><a href="https://kavach.pallabdas.me/app/lab">Attack Lab</a>: choose a scenario and compare protection.</em></td>
    <td><em><a href="https://kavach.pallabdas.me/app/evals">Evaluations</a>: inspect saved reports and scenario outcomes.</em></td>
  </tr>
</table>

## Tech stack

| Component | Purpose | License |
| --- | --- | --- |
| Python, Pydantic and PyYAML | Gateway, typed actions and YAML policy | PSF / MIT / MIT |
| FastAPI and Uvicorn | HTTP API, dashboard serving and event stream | MIT / BSD-3-Clause |
| OpenAI Agents SDK, OpenAI Python SDK and MCP SDK | Function-tool wrappers, Responses API and stdio proxy | MIT / Apache-2.0 / MIT |
| React, TypeScript, Vite and React Router | Dashboard and landing builds, types and navigation | MIT / Apache-2.0 / MIT / MIT |
| Tailwind CSS and Lucide | Dashboard styling and icons | MIT / ISC |
| Three.js and postprocessing | Landing page's armor scene and rendering effects | MIT / Zlib |
| GSAP and Lenis | Landing motion and scrolling | GSAP standard license / MIT |
| Inter, Geist Mono, Cal Sans and Tiro Devanagari Hindi | Locally bundled fonts | SIL Open Font License 1.1 |

See [third-party notices](THIRD_PARTY_NOTICES.md) for upstream links and package details.

## Quick start

Install [Git](https://git-scm.com/downloads), [uv](https://docs.astral.sh/uv/getting-started/installation/) and [Node.js 24 LTS](https://nodejs.org/). The package supports Python 3.11+; this setup uses Python 3.12, matching CI. `uv` manages the Python environment from the lockfile.

```sh
git clone https://github.com/Hydra-Of-Malice/Kavach-Agentverse2026.git
cd Kavach-Agentverse2026/project
uv sync --locked --all-extras --python 3.12
npm --prefix frontend ci
npm --prefix frontend run build
uv run --locked python -m server.app
```

Open **http://localhost:8765** for the dashboard and API. A fresh checkout runs the scripted demo without a `.env` file or model credentials. The commands also work in Windows PowerShell without activating a virtual environment. Open **/playground** to try your own attack as a dry run, or lint the policy with `uv run --locked kavach-lint policy.yaml`.

For optional live models or Telegram, copy `project/.env.example` to `project/.env` using your editor and follow [Configuration](docs/CONFIGURATION.md). Restart the server after changing its settings. `KAVACH_OFFLINE=1` disables model calls even if credentials are present.

For dashboard development, run `npm --prefix frontend run dev` from `project/` in another terminal and open **http://localhost:5173**. Keep the Python server running. For the separate landing page, run these commands from the repository root:

```sh
npm --prefix landing ci
npm --prefix landing run dev
```

Open **http://localhost:5180**. Its launch buttons use the dashboard development server by default. See [Troubleshooting](docs/TROUBLESHOOTING.md) if a page or API connection is missing.

### Checks

From `project/`, after installing the locked dependencies:

```sh
uv run --locked python -m pytest tests -q
uv run --locked python -m evals.run_eval --check --sarif test-results/kavach-eval.sarif
uv run --locked python -m kavach.lint policy.yaml
uv pip check
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix ../landing ci
npm --prefix ../landing run build
```

The second command is the security regression gate: it exits non-zero unless every attack is stopped, no normal task is blocked and no run crashed, and it writes a SARIF file of the decisive rules. The [quality workflow](.github/workflows/quality.yml) runs it on every push and weekly, with npm dependency audits, isolated Chromium journeys and a Docker smoke test. Browser journeys require macOS or Linux; install Chromium with `uv run --locked python -m playwright install chromium` before running `uv run --locked python -m pytest browser_tests -q`. Linux may need `playwright install --with-deps chromium`. See the [developer guide](project/README.md#quick-start) for the full check and container commands.

To reproduce just the scripted Goa bus evaluation without replacing saved reports:

```sh
uv run --locked python -m evals.run_eval --only demo-heist
```

### Deploy

<p align="center">
  <img src="docs/images/diagram-hosting.png" width="800"
       alt="Deployment: kavach.pallabdas.me on Vercel serves the landing page and dashboard and proxies /api to one API process on Render, which calls the Anthropic API, Telegram and optional Slack or Discord webhooks">
</p>

The checked-in [Vercel configuration](vercel.json) builds the landing page at `/`, copies the dashboard under `/app`, and proxies HTTP API requests to the API container, which runs on Render from the [blueprint](render.yaml) (`kavach-cv3e.onrender.com`; an always-on `1c-2g` machine). The dashboard reads the event stream directly from the API origin, so the website origins are listed in `KAVACH_CORS_ORIGINS`. Run one API process, and mount persistent storage at `/data` for logs and signing material when the host offers it.

The blueprint deploys with `KAVACH_PUBLIC=1`: visitors get scripted runs, web approvals and a read-only policy. Render generates `KAVACH_OPERATOR_TOKEN` (read it in the service's Environment tab; the dashboard's **Operator** button then unlocks the kill switch, policy edits and the live model for the team, while visitors get `KAVACH_PUBLIC_MODEL_RUNS` live-model runs a day). Three secrets you add in the same tab complete the hosted demo: `ANTHROPIC_API_KEY` (live Claude agent and reviewer judge), `TELEGRAM_BOT_TOKEN` (approvals on the operator's phone) and `KAVACH_WEBHOOK_URL` (Slack or Discord alerts). See [configuration](docs/CONFIGURATION.md). `project/deploy/aws-lightsail.sh` is the alternative for an AWS Lightsail container. For a local container, run these commands from the repository root:

```sh
docker build -t kavach project
docker run --rm -p 8765:8765 -e KAVACH_PUBLIC=1 -v kavach-data:/data kavach
```

The container serves the dashboard and API; the separate landing page uses its own web build. See the [deployment notes](project/README.md#deploy-the-public-demo) for storage, stream configuration and hosting details.

## Repository map

| Path | What it holds |
| --- | --- |
| `project/kavach/` | Gateway, policy, vault, provenance, consent, spend, verifier, audit, rule catalogue, linter and report library |
| `project/kavach/integrations/` | Agents SDK (wrapper and native hooks), Responses, MCP, browser-agent, Telegram, webhook and signed message adapters |
| `project/demo/` | Synthetic YatraKart world, TravelDost agents and scenarios |
| `project/server/` | FastAPI routes, event stream and demo-site pages |
| `project/frontend/` | React dashboard |
| `project/evals/` | Evaluation harness with the regression gate, the JSONL benchmark export, method and checked-in reports |
| `project/tests/`, `project/browser_tests/` | Python regressions and isolated browser journeys |
| `project/policy.yaml` | Commented policy used by the demo |
| `project/deploy/`, `project/Dockerfile` | Container and hosting helpers |
| `landing/` | React and Three.js landing page, fonts, models and Blender scripts |
| `docs/`, `project/docs/` | Setup guides, architecture, API, threat model and QA evidence |
| `research/`, `IDEAS*.md`, `TASKS.md`, `RULES_AND_SUBMISSION.md` | Hackathon research (event scrape, 2026 winners, competitor features, problem statements), ideas and submission planning |
| `docs/superpowers/` | The design spec and implementation plan of the November 2026 expansion |
| `docs/pitch/` | The pitch deck as PowerPoint and PDF |

## Documentation

- [Documentation index](docs/README.md): all guides and implementation references.
- [Architecture](docs/ARCHITECTURE.md): components, outside services, request sequence and deployment.
- [Configuration](docs/CONFIGURATION.md): defaults, credentials, offline mode and browser settings.
- [User guide](docs/user-guide.md): the demo flow and every dashboard page.
- [Troubleshooting](docs/TROUBLESHOOTING.md): setup, models, streaming and audit persistence.
- [Developer guide](project/README.md): library integration, evaluations and full verification commands.
- [HTTP API](project/docs/API.md): routes, events, errors and state contracts.
- [Threat model](project/docs/THREAT_MODEL.md): controls and residual risks.
- [Landing page](landing/README.md): visual design, motion and asset builds.
- [Pitch deck](docs/pitch/Kavach-AgentVerse26-pitch.pdf): the 18-slide submission deck ([PowerPoint](docs/pitch/Kavach-AgentVerse26-pitch.pptx)).
- [Event notes](docs/EVENT_NOTES.md): the original event research, last checked on 29 October 2026.

## Known limits

- The travel world is synthetic. The demo does not book real trips, move real money or send real email.
- Saved benchmark results describe the shipped scenarios and historical runs. They do not prove coverage of unseen attacks or guarantee future model behavior.
- The HTTP API has no user authentication or per-user isolation. Live runs, approvals, vault state and event history are in memory and require one API process.
- Data detectors use Indian identifier patterns and checksums. Novel encodings and attacks entirely inside trusted destinations remain residual risks; policy quality and approvals matter.
- Real payment executors need provider idempotency and cancellation handling. Local spend holds cannot undo an already accepted external payment.
- The SDK wrapper covers function tools, and the MCP proxy returns scanned text and serialized structured output. Hosted tools and native image/audio results need additional integration.

## License

MIT. See [the project license](project/LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
