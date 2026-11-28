# Submission checklist — HackIndia AgentVerse '26

This is an implementation and handoff checklist, not confirmation of the event's final submission rules. The archived
[event notes](../../docs/EVENT_NOTES.md) identify items that still need checking with the organizers, including the team repository and final
submission format. Do not treat historical benchmark reports as a fresh remote-service check.

| Deliverable | Current state | Evidence or location |
|---|---|---|
| Gateway, policy, vault, consent, provenance, spend and audit | Implemented; offline regression checks cover security boundaries and failures | `kavach/`, `tests/`, `docs/QA_CORE.md` |
| Synthetic demo and evaluation scenarios | Hero demo + 30 attacks + 20 benign tasks, each runnable with/without Kavach | `demo/`, `evals/` |
| Saved evaluation evidence | Historical scripted/live/judge reports checked in; new HTTP reports use runtime storage | `evals/results/`, `docs/QA_INTEGRATIONS.md` |
| Dashboard | Attack Lab, run history/detail, approval/denial, audit replay/export/tamper, policy, vault, evals and integration status | `frontend/`, `browser_tests/`, `docs/QA_WEB.md` |
| Landing page | Separate React/Three.js build with responsive and reduced-motion paths; browser checks exercise its local interactions and launch links | `../landing/`, `browser_tests/` |
| Agents SDK / Responses / MCP | Function-tool wrappers, guarded Responses loop and local stdio proxy; malformed inputs and upstream failures tested offline | `kavach/integrations/`, `tests/test_integrations.py`, `tests/test_mcp_proxy.py` |
| Authenticated inter-agent messages | Host signs after approval/release; recipient checks payload/context/freshness and consumes nonce once; protected demo adapters use it | `kavach/integrations/agent_messages.py`, `tests/test_agent_messages.py` |
| Telegram approvals | Pairing, authorization, pending delivery, expiry and shutdown behavior tested against a fake Bot API; a real token/chat still needs operator verification | `kavach/integrations/telegram.py`, `tests/test_telegram.py` |
| Spoken read-back | Browser speech synthesis with on-screen Approve/Deny; no speech-recognition approval or speaker authentication | `frontend/src/lib/speech.ts` |
| Reproducible setup | Python `uv.lock` and both npm lockfiles; Python 3.12 / Node 24 quickstart | `README.md`, `pyproject.toml`, `uv.lock` |
| Automated quality workflow | Locked dependencies, dependency checks/audits, Python/dashboard tests, both builds, isolated Chromium journeys and a real Docker smoke test | `../.github/workflows/quality.yml` |
| Architecture, API and threat model | Local contracts, persistent-state limits and integration boundaries documented | `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/THREAT_MODEL.md` |
| Deployment configuration | Dockerfile, Render blueprint and existing Lightsail/Vercel wiring present; current hosted behavior was not revalidated in offline QA | `Dockerfile`, `../render.yaml`, `deploy/`, `../vercel.json` |
| Public site/demo URLs | Existing URLs recorded; pre-submission smoke check remains an operator task | `README.md` |
| Demo script | Shot list available | `docs/DEMO_SCRIPT.md` |
| Playground and dry-run API (22 Nov 2026) | `POST /api/check` with observed-content provenance, limits and public-mode access; the `/playground` page with presets | `server/app.py`, `frontend/src/pages/Playground.tsx`, `tests/test_server.py`, `browser_tests/` |
| Rule catalogue, policy citations and linter | Every rule id documented with OWASP ASI, MCP and LLM codes; `policy_ref`/`policy_line` on findings; `kavach-lint` and lint endpoints | `kavach/catalog.py`, `kavach/lint.py`, `tests/test_catalog.py`, `tests/test_lint.py` |
| Voice and Hindi approvals | EN / हिन्दी read-back and chrome; fail-safe spoken decisions bound to the payment amount | `frontend/src/lib/i18n.ts`, `frontend/src/lib/voice.ts` and their tests |
| Reports and SARIF | Markdown incident report and SARIF 2.1.0 per run; SARIF for the evaluation | `kavach/report.py`, `tests/test_report.py` |
| Canaries, kill switch, feedback | Decoy values that trip `egress.canary`; `POST /api/guard` pause; `POST /api/decisions/{id}/feedback` | `kavach/vault.py`, `kavach/gateway.py`, `tests/test_canary.py`, `tests/test_gateway.py` |
| Alert webhooks | Signed POSTs for Slack, Discord or JSON receivers, tested against a mock transport | `kavach/integrations/webhook.py`, `tests/test_webhook.py` |
| Agents SDK native hooks and browser adapter | `native_guard` (tool guardrail + `needs_approval`); `guard_page` for Playwright with read-back verification | `kavach/integrations/agents_sdk.py`, `kavach/integrations/browser.py`, their tests |
| Regression gate and benchmark | `run_eval --check --sarif` in CI (push and weekly); `kavach-bench.jsonl` | `evals/`, `.github/workflows/quality.yml` |
| Pitch deck | 18 slides in the website's dark palette: architecture and hosting diagrams, a feature grid with the site's 3D icons, a comparison table and an adoption path; PowerPoint and PDF (28 Nov 2026) | `../../docs/pitch/` |
| Final demo video | Recording in progress; add the link to the README before the 5 Dec freeze | `docs/DEMO_SCRIPT.md` |
| HackIndia submission | Team Vulcan submits on its HackIndia team page: problem statement, idea, one project .zip, then "Mark as submitted" | `docs/OPEN_QUESTIONS.md` |
| License and authors | MIT, Aditya Arnav and Pallab Das | `LICENSE`, `README.md` |

## Features outside the shipped demo

- A real computer-use agent is on hold. The Playwright suite verifies the app; it is not an agent using a hosted
  computer-use tool. YatraKart booking, payments and email are synthetic world operations.
- Live OpenAI/Azure and real Telegram delivery require credentials and a separate operator smoke check. Offline
  SDK and transport tests do not establish current account availability or a model's quality.
- There is no multi-user authentication, durable run/approval recovery or distributed worker coordination. The
  HTTP API is a single-process demo; persistent files cover audit/key material, pairing, policy and eval reports.
- The message adapter supplies host authentication with an in-memory nonce cache, not a transport or durable
  receiver service. Applications using other function tools or MCP must install the adapter explicitly.
- SDK hosted tools are outside the function-tool wrapper. The MCP proxy returns scanned text and serialized
  structured output rather than preserving native image/audio result types.

These limits are scoped in `docs/THREAT_MODEL.md` and `docs/QA_INTEGRATIONS.md`; they should not be presented as
completed production features in a pitch or submission.
