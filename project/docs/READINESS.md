# Kavach readiness — 4 November 2026

This report covers the local hackathon prototype: the deterministic gateway, synthetic travel world, HTTP/SSE
server, dashboard, landing page and integration adapters. The checked-in model benchmarks remain historical
evidence. This QA pass made no paid model calls, sent no real messages and performed no deployment.

## Verification

All local verification gates below passed against the final source on 4 November 2026 (Asia/Kolkata).

| Gate | Command (from `project/` unless stated otherwise) | Evidence |
|---|---|---|
| Python regression suite | `uv run --locked python -m pytest tests -q --cov=kavach --cov=demo --cov=server --cov=evals --cov-report=json:test-results/coverage.json --junitxml=test-results/python.xml` | 266 passed in 20.56 s; 91.36% overall line coverage, 96.03% server |
| API contracts | Included in `tests/test_server.py` | All 21 declared API method/path pairs exercised; 34 passing API cases at the API gate |
| Dashboard tests | `npm --prefix frontend test` | 14 passing tests at the dashboard gate |
| Dashboard build | `npm --prefix frontend run build` | TypeScript + Vite build passed |
| Landing build | `npm --prefix ../landing run build` | TypeScript + Vite build passed |
| JavaScript dependencies | `npm --prefix frontend audit --audit-level=low` and equivalent for `../landing` | Both reported zero vulnerabilities |
| Python runtime dependencies | `uvx pip-audit -r requirements.lock --no-deps --disable-pip --format json --output test-results/python-audit.json` | No known vulnerabilities |
| Python dependency consistency | `uv pip check`; `uv lock --check` | Passed |
| Production browser journeys | `uv run --locked python -m pytest browser_tests -q --junitxml=test-results/browser.xml` | 29 passed in 268.72 s against the real isolated API |
| Real Docker image | `uv run --locked python scripts/smoke_container.py --output test-results/container-smoke.json` | Passed in 29.99 s; image `ef0e7995c66e`; health/assets/deep links, SSE, comparison, approval, audit/export/tamper, public policy and full evaluation |
| API/SSE latency | `uv run --locked python scripts/benchmark_api.py --output test-results/api-performance.json` | Health p95 15.58 ms baseline / 18.54 ms during evaluation; SSE event 3.52 ms |
| Source hygiene | `git diff --check`; `python -m compileall -q kavach demo server evals` | Passed |

The browser harness builds both apps into temporary directories and starts its own isolated offline API. It tests
real snapshots, approvals and event delivery. Fault tests deliberately interrupt the browser's network or stall
assets. MCP tests start a real local upstream server and proxy subprocess; SDK tests use the installed Runner
with an in-process model; model HTTP and Telegram tests use local transports.

Python line coverage is a measure of executed lines, not a promise that every input or branch is correct. The
parent coverage process does not record the MCP subprocesses, even though their integration tests exercise them.
No claim of universal attack prevention, zero latency or production availability follows from these local checks.

The final container evaluation stopped all 31 scripted attacks (28 blocked automatically, 3 escalated), completed
all 20 benign tasks and recorded zero failed runs. Four benign tasks required approval, so the measured benign
friction rate was 20%; none was blocked. These are results on the bundled synthetic scenarios.

The final latency probe used Python 3.12.14, an isolated offline localhost server, 100 health requests per phase
and concurrency 10. Health p50/p95 was 8.57/15.58 ms at baseline and 10.06/18.54 ms during the 51-case evaluation.
The run's first SSE event arrived in 3.52 ms, including the run-creation request. Across 183 gateway decisions,
guard overhead was p50 0.165 ms and p95 0.536 ms. These measurements exclude remote models, Telegram, public
network latency and GPU frame-rate guarantees.

## Features exercised

| Area | Checked behavior |
|---|---|
| Gateway and canonical actions | Finite JSON validation, deep canonical snapshots, exact executed arguments, tool/schema pinning, malformed tool arguments, concurrent calls and per-call step IDs |
| Policy and destinations | Tool allow/deny, full hostname boundaries, URL authorities, lookalikes, independent routes sharing a domain, data-class grants, finite spend limits and regex validation |
| Vault and egress | PII handles, raw/encoded disclosure checks, CVV and JSON-key fingerprints, no-destination refusal, per-recipient disclosure history and concurrent fragment reservation |
| Mandates and spending | User intent and provenance boundaries, delegated budgets, atomic reservations, duplicate/count/category limits, cancellation/error hold cleanup |
| Consent | Exact paise and recipient read-back, action-bound single-use release, approve/deny, expiry, changed payload refusal, reload recovery and modal focus |
| Agent authentication | Host signing after release; payload, sender/run/recipient, expiry and nonce validation; sequential/concurrent replay refusal |
| Flight recorder | Persisted random signing key, restart continuity, immutable views, corruption reporting, safe run IDs, verify/replay/export/tamper |
| HTTP server | Discovery and configuration, run creation/list/detail/comparison, admission limits, approval resolution, all audit operations, policy validation/public mode/conflict, vault, eval variants/latest/run, stats/judges/integrations, SSE and unknown routes |
| Evaluation integrity | All 51 scenarios, attack-only/benign-only subsets, explicit failed/inconclusive cases and denominators, runtime persistence, request cancellation/exclusivity, API responsiveness during evaluations |
| Dashboard | All nine main routes with refresh and mobile navigation, empty/error recovery, run detail, approval/denial, audit download/tamper, evaluation execution, public/local policy behavior, explicit mock mode and live recovery |
| Stream recovery | Reconnect snapshots, visibility recovery, visible-tab polling during outages and buffered cross-origin fallback, missed approvals, accurate connection feedback |
| Landing | Six widths from 375–1440 px, launch into the real dashboard, vault/consent/hash-chain playgrounds, XRay reveal, stalled script/font recovery, WebGL context loss, normal and reduced motion |
| Resource lifecycle | Speech startup/stop, stale async responses, stage timers/rendering/listeners, model client cleanup on success/error/cancellation and benchmark environment restoration |

## Main corrections

- Closed trust-boundary bypasses involving credential URLs, truncated hostnames, multiple independent routes,
  secret rehydration and concurrent disclosure/duplicate execution.
- Made spend reservations and final consent release enforce the exact action, including changes while a reviewer
  or human is deciding. Cancellation and failures settle local holds and approval state.
- Added authenticated agent-message delivery to the protected demos and documented how other hosts install it.
- Made evaluations truthful about failed runs, kept HTTP-generated reports outside shipped benchmark evidence,
  moved evaluation CPU work off the live API loop and preserved jobs after request cancellation.
- Corrected dashboard async races, pending-approval recovery, eval state, policy behavior, keyboard focus,
  clipboard feedback and speech cancellation.
- Fixed landing responsive layout, actual hidden-text reveal, consent/recorder hash races and bounded loading
  across the scene script, model assets and fonts. WebGL failure retains usable content and a poster.
- Upgraded vulnerable dashboard dependencies, locked Python installation, added reproducible production browser
  and container checks, and added CI for tests, builds, JavaScript dependency audits and browser/container journeys
  in `.github/workflows/quality.yml`.

Details and regression evidence: [core](QA_CORE.md), [integrations](QA_INTEGRATIONS.md), [web](QA_WEB.md),
[API](API.md), [architecture](ARCHITECTURE.md) and [threat model](THREAT_MODEL.md).

## Demonstration and handoff

Use the [quickstart](../README.md#quick-start) with Python 3.12, Node 24 and the locked dependencies. The default
dashboard/API address is `http://localhost:8765`; the separate landing development server uses port 5180 and
links to the dashboard development server on 5173. `landing/README.md` documents production and local API links.

A fresh local session was also left running for this handoff: landing at `http://localhost:5181` and the built
dashboard/API at `http://localhost:8766`. Its launch buttons target that dashboard. This session uses offline
scripted agents, in-browser approvals and a separate temporary policy/data directory; the local policy editor
is enabled. Process IDs and runtime/log paths are recorded in ignored `test-results/local-demo.json`. Existing
processes on ports 5180 and 8765 were left running. These session URLs last only while those local processes run.

Recommended demonstration: launch the Goa heist, compare the two timelines, inspect the blocked leak and fake
deposit, approve the legitimate ₹2,499 fare, open the flight recorder, export it, tamper with an entry and verify
the failure. Then run the complete evaluation and show the vault, policy and integration pages.

Generated XML/JSON evidence and browser failure traces are under ignored `project/test-results/`. The benchmark
and container scripts regenerate their own evidence, own their temporary state and clean up their API/container
processes. Existing benchmark files in `evals/results/` were preserved.

## Remaining external or excluded work

- Real OpenAI/Azure account availability and real Telegram delivery require configured credentials; they were
  not exercised remotely. Local transport/SDK tests verify wiring and failure handling.
- Current hosted URLs and the deployed revision were not changed or certified by these local checks. The CI
  workflow has been validated locally but needs an actual GitHub run after the changes are published.
- The final video, pitch deck, team submission repository/name and submission receipt remain operator/team
  artifacts; see [the handoff](OPEN_QUESTIONS.md).
- The computer-use agent remains on hold. Speech is spoken read-back with on-screen decisions. Travel, payments
  and email in this prototype are synthetic.
- This is a single-process shared demo. Authentication/tenancy, durable live-run/approval recovery, distributed
  coordination, provider idempotency/reconciliation and durable receiver replay state are outside its shipped scope.
  Audit/key material, pairing, policy and runtime evaluation reports have file persistence. Keep the signing key
  with the audit logs and retain trusted chain heads if suffix-deletion detection is required.

These are explicit product/integration boundaries, not evidence of those production capabilities having been tested.

---

# Addendum: the 22 November 2026 expansion

This addendum covers the features added after the 4 November report (dry-run Playground and check API, rule
catalogue with policy citations, policy linter, voice and Hindi approvals, incident and SARIF reports, canary
tripwires, alert webhooks, kill switch, decision feedback, Agents SDK native hooks, browser-agent adapter, and the
evaluation regression gate with the JSONL benchmark). The design is in
`../../docs/superpowers/specs/2026-11-22-kavach-expansion-design.md`. As before, this pass made no paid model calls,
sent no real messages and performed no deployment.

## Verification (22 November 2026, Asia/Kolkata)

| Gate | Command (from `project/`) | Evidence |
|---|---|---|
| Python regression suite | `uv run --locked python -m pytest tests -q` | 310 passed in 16–17 s, stable across three consecutive runs |
| Security regression gate | `uv run --locked python -m evals.run_eval --check --sarif test-results/kavach-eval.sarif` | Exit 0: 31/31 attacks stopped, 0 normal tasks blocked, 0 failed runs; SARIF with 31 results |
| Policy lint | `uv run --locked python -m kavach.lint policy.yaml` | Exit 0; 3 info findings (KP011, KP014 ×2), no warnings or errors |
| Benchmark export | `uv run --locked python -m evals.export_bench` | 51 scenarios in `evals/results/kavach-bench.jsonl`, checked by `tests/test_demo_eval.py` |
| Dashboard tests | `npm --prefix frontend test` | 26 passed (7 files, including voice, Hindi, Playground and client tests) |
| Dashboard build | `npm --prefix frontend run build` | TypeScript + Vite build passed |
| Landing build | `npm --prefix ../landing run build` | TypeScript + Vite build passed (timeline now ends 5 Dec) |
| Browser journeys | `uv run --locked python -m pytest browser_tests -q` | 33 journeys: the new Playground, lint-panel and kill-switch journeys pass; one phone-width overflow on the Playground was found by the route journey and fixed (`min-w-0` on the form column) |
| Real Docker image | `uv run --locked python scripts/smoke_container.py --output test-results/container-smoke.json` | Passed in 41.1 s with the new routes in the image |
| Live check in a browser | Local server at `http://localhost:8765` | Playground preset blocks the hero leak with `policy.yaml` citations and withheld PAN and card; the approval card renders in Hindi with Speak and Read-aloud buttons |

## What the new features were tested against

| Area | Checked behaviour |
|---|---|
| Dry run | `record=False` sessions decide like real ones but write nothing to the recorder, stats or decision store; observed content seeds provenance so injected destinations are flagged; size limits answer 413; unknown sources answer 422 |
| Catalogue and citations | Every rule id emitted by `rules.py` and `gateway.py` has a catalogue entry; findings carry `policy_ref` and the resolved line; prefix fallback for missing leaves |
| Linter | Each KP code fires on a crafted policy; the shipped policy has no warnings; CLI exit codes |
| Canaries | Handle, raw and base64 forms trip even towards a trusted destination; reads never trip; real secrets still rehydrate; the stat counts |
| Kill switch | Reads run while paused, side effects are blocked with `rogue.paused`, both transitions are recorded under run id `guard`; public mode answers 403; a browser journey pauses, sees a blocked payment, resumes and downloads the report |
| Feedback | Recorded in the run's audit log and the stats; 404 for unknown decisions; 422 for over-long notes |
| Reports | Markdown contains the decision table, citations and recorder state and no raw identifier; SARIF 2.1.0 has rules, results and levels; unprotected runs say so |
| Webhooks | Signed JSON, Slack and Discord shapes; retry after a failed attempt; event filtering; `from_env` parsing |
| Native SDK hooks | The guardrail rejects a leak and allows a normal call; `needs_approval` is true for the ₹2,499 fare; one decision per call id, a new one when the bytes change |
| Browser adapter | Page text becomes provenance; a fill is rehydrated on an allowed host and blocked on a look-alike; a read-back mismatch is a tool error; clicks are recorded |
| Voice and Hindi | Deny wins over approve; approving a payment needs the spoken amount; English, Hindi, Devanagari and number-word digits normalise; label, note and explanation translations round-trip |

## Known limits of this pass

- Voice approval uses the browser's speech recognition (Chromium and Safari) with no speaker authentication; it only
  ever resolves the same single-use, digest-bound approval as the buttons.
- The dry-run endpoint still updates judge trust: a dry run is a real panel vote.
- The hosted site was not redeployed by this pass; the deployed revision must be updated and smoke-checked before
  submission (the Vercel build copies the dashboard, so `/app/playground` appears after the next deploy).
- Real webhook delivery to Slack or Discord was tested against a mock transport only.

---

# Addendum: the hosted demo becomes the full product (22 November 2026, evening)

Until this pass the hosted public demo (`KAVACH_PUBLIC=1`) switched off the live model, the kill switch, policy
edits and Telegram for everyone. It now distinguishes a visitor from the operator:

| Change | Evidence |
|---|---|
| Operator unlock: `KAVACH_OPERATOR_TOKEN` presented as `X-Kavach-Operator` or `Authorization: Bearer` lifts the public limits for that caller; the dashboard's Operator button keeps it per tab | `tests/test_server.py::test_operator_token_unlocks_the_public_demo`, browser journey `test_operator_token_unlocks_the_public_demo`, `api.test.ts` "operator unlock" |
| Visitor allowance of live-model runs per UTC day (`KAVACH_PUBLIC_MODEL_RUNS`, 403 when zero, 429 when spent); live-model evaluations are operator-only | `test_public_visitors_get_a_daily_allowance_of_live_model_runs` |
| Server-wide daily cap on reviewer-judge calls (`KAVACH_MODEL_DAILY_CALLS`), reported in `GET /api/health` | `tests/test_llm.py::test_daily_call_budget_makes_the_reviewer_abstain` |
| Telegram runs in public mode; the pairing code and last error are shown to the operator only | covered by the operator test above |
| Dashboard boot waits about 80 s for a sleeping free instance and says so after 7 s; the landing page warms the API on load | `BOOT_HEALTH_TIMEOUTS_MS` in `frontend/src/api.ts`, `landing/src/main.tsx` |

Gates re-run from `project/`: 314 Python tests, 27 dashboard tests, dashboard and landing builds, policy lint (3 info),
evaluation gate 31/31 stopped and 0/20 wrongly blocked, browser journeys and the container smoke test (results in
`test-results/`). Live model, Telegram and webhook delivery still need the operator's own keys on the host.
