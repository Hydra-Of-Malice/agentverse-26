# Documentation

Start with the [project overview](../README.md), then use the guides below to run Kavach or inspect its implementation.

| Document | What it covers |
| --- | --- |
| [User guide](user-guide.md) | The demo, approvals, run history, flight recorder and other dashboard pages |
| [Architecture](ARCHITECTURE.md) | Components, request flow, stored state and deployment diagrams |
| [Configuration](CONFIGURATION.md) | Server, model, Telegram, MCP and browser settings |
| [Troubleshooting](TROUBLESHOOTING.md) | Setup, model availability, streaming and persistence problems |
| [Developer guide](../project/README.md) | Library integration, evaluation commands, tests and container checks |
| [Library architecture](../project/docs/ARCHITECTURE.md) | Gateway, consent, provenance, vault, spend and verification modules |
| [HTTP API](../project/docs/API.md) | Request and response contracts, errors, events and public mode |
| [Threat model](../project/docs/THREAT_MODEL.md) | Trust boundaries, controls and residual risks |
| [Landing page](../landing/README.md) | Visual design, motion, 3D assets and the separate site build |
| [Readiness](../project/docs/READINESS.md) | Verification evidence and remaining operational checks |
| [Core QA](../project/docs/QA_CORE.md) | Gateway and security regression coverage |
| [Web QA](../project/docs/QA_WEB.md) | Dashboard, landing and isolated browser checks |
| [Integration QA](../project/docs/QA_INTEGRATIONS.md) | Agents SDK, Responses, MCP, Telegram and message adapter coverage |
| [Evaluation method](../project/evals/README.md) | Scenarios, simulated approvals, harm measurements and report variants |
| [Demo script](../project/docs/DEMO_SCRIPT.md) | The Goa bus demonstration and recording sequence |
| [Deliverables](../project/docs/DELIVERABLES.md) | Implemented features and submission artifacts |
| [Open questions](../project/docs/OPEN_QUESTIONS.md) | Submission details and operator handoff |
| [Event notes](EVENT_NOTES.md) | The original event research, last checked on 29 October 2026 |
| [Third-party notices](../THIRD_PARTY_NOTICES.md) | Licenses for the main dependencies, fonts and visual assets |

The existing library, API, security, design and QA documents remain the detailed references for those subjects.

Sources: [Python package and commands](../project/pyproject.toml), [HTTP server](../project/server/app.py), [dashboard routes](../project/frontend/src/App.tsx), [CI workflow](../.github/workflows/quality.yml).

## GitHub repository metadata

A maintainer with repository-settings access can set the website, description and topics with:

```sh
gh repo edit Hydra-Of-Malice/Kavach-Agentverse2026 --homepage https://kavach.pallabdas.me/ --description "Kavach checks AI agent tool calls against a policy, binds approvals to actions, and records tamper-evident audit logs." --add-topic ai-agents --add-topic prompt-injection --add-topic agent-safety --add-topic openai-agents-sdk --add-topic mcp --add-topic python --add-topic react
```

To set the repository's social preview, upload [the hero image](images/hero.png) in **Settings → General → Social preview**.
