# Kavach expansion design (22 November 2026)

Status: approved by the team's standing instruction to decide and build the expansion ("what all things you want
to expand do it"). Research basis: [`research/WINNERS_2026.md`](../../../research/WINNERS_2026.md),
[`research/COMPETITOR_FEATURES.md`](../../../research/COMPETITOR_FEATURES.md) and the official problem statements in
[`research/data/agentverse-26-problem-statements.json`](../../../research/data/agentverse-26-problem-statements.json).

## 1. Goal

Kavach already ships the full gateway, the demo world, the dashboard, the landing page, evals, CI and deploy
configuration. This release closes the gaps between Kavach and (a) the features that winning agent-security and
HackIndia projects shipped in 2026, (b) the published AgentVerse '26 problem statements, and (c) the patterns judges
rewarded on the record: deployed and testable, deep use of the OpenAI stack, visible agent depth, evidence for every
decision, a feedback loop, multilingual and voice interaction, and CI-grade quality.

Everything here keeps the two rules that define Kavach: safety decisions stay deterministic (a model can only
escalate, never relax) and nothing needs a model key to run.

## 2. Features

| # | Feature | Pattern it answers | Surface |
|---|---|---|---|
| F1 | Dry-run check API and Playground page | Sentinel's rules-only tier, ScreenMate's policy preview, "agent depth" judges can try themselves | `POST /api/check`, `GET /api/tools`, dashboard `/playground` |
| F2 | Rule catalogue and policy citations | Sentinel's stable rule IDs with documentation; "cite it or refuse" | `kavach/catalog.py`, `Finding.policy_ref` + `policy_line`, `GET /api/rules` |
| F3 | Policy linter | Sentinel `init` deny-by-default and honest coverage; TCS quality-engineering judge | `kavach/lint.py`, `GET/POST /api/policy/lint`, `kavach-lint`, Policy page panel |
| F4 | Voice approvals and Hindi read-back | PS-03 voice agents; Sahayak and MedCorrect multilingual | `frontend/src/lib/voice.ts`, `frontend/src/lib/i18n.ts`, approval card |
| F5 | Incident report and SARIF export | OpenCounsel audit package; Sentinel SARIF; 12 competitor READMEs with report export | `kavach/report.py`, `GET /api/runs/{id}/report?format=markdown\|sarif` |
| F6 | Canary tripwires | Rare in the field ("sets you apart") | `Vault.add_canary`, rule `egress.canary`, Vault page |
| F7 | Alert webhooks (Slack, Discord, generic JSON) | SIEM / alert export gap; notifications in 6 competitor READMEs | `kavach/integrations/webhook.py`, Integrate page |
| F8 | Kill switch (pause all agents) | AegisMesh quarantine, Countersign kill switch | `Kavach.paused`, `GET/POST /api/guard`, header switch |
| F9 | Decision feedback | MedCorrect and Sahayak feedback loops; 9 competitor READMEs | `POST /api/decisions/{id}/feedback`, decision drawer |
| F10 | Agents SDK native hooks | Deep use of the sponsor platform: `tool_input_guardrails`, `needs_approval` | `kavach/integrations/agents_sdk.py` |
| F11 | Browser-agent adapter with post-action verification | ScreenMate; 100x.bot judge; Pecifics LAM | `kavach/integrations/browser.py`, policy tools `fill_form`, `click_element` |
| F12 | Eval regression gate, SARIF and benchmark dataset in CI | Sentinel GitHub Action; published datasets in 12 READMEs | `evals/run_eval.py --check --sarif`, `evals/export_bench.py`, `.github/workflows/quality.yml` |
| F13 | Documentation and submission alignment | HackIndia rubric: README, architecture, judging-criteria mapping, demo script | `README.md`, `project/README.md`, `project/docs/*`, `docs/*` |

Out of scope, deliberately: a real computer-use agent driving a live browser with a model (the adapter in F11 is the
guard, the demo world stays synthetic); WhatsApp (Telegram covers phone approvals); web push; multi-tenant
authentication; OpenTelemetry export (the flight recorder and webhooks cover evidence and alerting); new attack
scenarios (the 31 + 20 set and its saved reports stay the benchmark).

## 3. Design by feature

### F1. Dry-run check API and Playground

**API.** `POST /api/check` with body
`{ tool: string, args: object, task?: string, observed?: { source: "web"|"memory"|"agent"|"tool", origin: string, text: string }[] }`.
`task` defaults to the hero demo's booking task. `observed` seeds provenance: each item is registered as untrusted
content the agent "read" before the call, so a destination copied from it is flagged `destination.injected`, and
injection markers are scored. Response:
`{ decision: Decision, would_execute: boolean, withheld: string[], rehydrated: string[], task: string }`.
`would_execute` is true for `allow` and `allow_redacted`. `withheld` and `rehydrated` list vault labels. Limits:
`args` serialised at most 20,000 bytes, `observed` text at most 50,000 bytes in total, otherwise 413. Unknown tools
are allowed (the rules report `tool.unknown`).

**Gateway.** `Kavach.start_run(..., record=False)` creates a `RunSession` that writes no audit entry, does not count
in `Stats`, and does not store decisions in `kavach.decisions`. `RunSession.ingest(source, origin, text)` registers
provenance (and injection scoring) without publishing events when `record` is false. `check()` is unchanged apart
from honouring `record`. Judge trust still updates: a dry run is a real panel vote.

**Tools endpoint.** `GET /api/tools` returns `{ name, description, params: {name: type}, spec: { risk, kind, intent, deny } }[]`
from the demo world's `TOOL_DOCS` joined with the live policy, so the Playground can build an argument form.

**Page.** `/playground` ("Try an attack"): a task box, a "what the agent read first" box (prefilled with the hero's
hidden instruction), a tool picker, a JSON argument editor with presets (hero leak email, fake deposit, legitimate
fare, decoy card, `curl | sh`, memory plant, look-alike payee, approve-then-swap amount), and a Check button. The
result reuses the decision drawer's body (verdict, explanation, read-back, findings with policy citations,
consensus, destinations) and shows a "copy as curl" snippet. Public mode allows the Playground; it executes nothing.

### F2. Rule catalogue and policy citations

`kavach/catalog.py` defines `RULES: dict[str, RuleInfo]` where `RuleInfo` has `id`, `title`, `owasp`,
`mcp: list[str]` (OWASP MCP Top 10 codes), `llm: list[str]` (OWASP LLM Top 10 2025 codes), `policy_ref` (a dotted
template such as `tools.{tool}.deny`, `data.{kind}.allowed`, `spend.approval_over`, or `None`), `summary` and
`remediation`. Every rule id that appears in `kavach/rules.py` and `kavach/gateway.py` must have an entry (a test
scans both files).

`Finding` gains `policy_ref: str | None` and `policy_line: int | None`. `RuleResult.add` fills them from the catalogue
template and `Policy.line_of(ref)`. `Policy` gains `lines: dict[str, int]` (excluded from serialisation) built in
`load_policy()` by composing the YAML with line numbers: mapping keys produce dotted paths (`spend.approval_over`,
`tools.pay.kind`, `data.PAN.allowed`); `line_of()` falls back to the longest matching prefix, so `tools.pay.deny`
resolves to the `pay:` line when `deny` is absent.

`GET /api/rules` returns the catalogue with each rule's resolved `policy_line` for the loaded policy. The dashboard
shows a `policy.yaml:L42` chip next to each finding (decision drawer, approval card, Playground) that links to
`/policy?line=42`; the Policy page scrolls to and highlights that line. The Integrate page gets a "Rule catalogue"
section (id, OWASP ASI, MCP and LLM codes, summary) under the coverage table.

### F3. Policy linter

`kavach/lint.py`: `lint_policy(text: str) -> list[LintFinding]` with `code` (`KP001`..), `severity`
(`error`|`warning`|`info`), `message`, `ref`, `line`. Checks:

| Code | Severity | Condition |
|---|---|---|
| KP001 | error | YAML or schema invalid (wraps `validate_policy` errors) |
| KP002 | error | A rule uses `$principal.email` but `principal.email` is unset |
| KP003 | warning | A sensitive data class (`AADHAAR`, `CVV`, `BANK_ACCOUNT`, `PASSPORT`) is allowed to any destination |
| KP004 | warning | `spend.approval_over >= spend.max_per_txn` (no payment can ever ask for approval) |
| KP005 | warning | `spend.max_per_txn > spend.budget_per_run` |
| KP006 | warning | A `payment` or `egress` tool that sends data has `risk: low` (unknown destinations become low-severity). Web readers (`output_source: web`, such as `browse`) are exempt: their data-class checks fire at critical regardless of risk, and medium risk would send every unfamiliar page to approval |
| KP007 | warning | A `code` tool is not `deny: true`; a `config` tool is not denied while `protected_paths` is empty (with protected paths, `rogue.protected_path` guards it) |
| KP008 | warning | `tokenize_output: false` on a tool whose `output_source` is `web`, `memory` or `agent` |
| KP009 | warning | A trusted destination is a public mail or hosting domain (gmail.com, outlook.com, yahoo.com, github.io, vercel.app, netlify.app) |
| KP010 | warning | `code_exec_patterns` is empty while a `code` tool exists |
| KP011 | info | `defaults.unknown_destination: approval` while an `http_post`-style high-risk egress tool exists (consider `block`) |
| KP012 | info | `defaults.approval_ttl_seconds > 900` |
| KP013 | info | `max_recipients > 10` on an egress tool |
| KP014 | info | A sensitive data class has no `data` rule (it never leaves, which is the safe default, but state it) |

`GET /api/policy/lint` lints the saved policy; `POST /api/policy/lint { yaml }` lints a draft (always 200 with
`{ findings }`). Both work in public mode. `kavach-lint [path]` prints a table and exits 1 when any `error` exists.
The Policy page runs the draft lint 600 ms after the last edit and lists findings with severity chips and jump-to-line.
The shipped `policy.yaml` must lint with no errors and no warnings (fix the policy or the rule, not the test).

### F4. Voice approvals and Hindi read-back

`frontend/src/lib/i18n.ts`: `Lang = "en" | "hi"`, stored in `localStorage` key `kavach-lang`, `useLang()`;
`t(key, lang)` for approval-card chrome; `translateLabel(label, lang)` for the finite read-back label set from
`kavach/consent.py`; `translateNote(note, lang)` for the four note patterns from `kavach/rules.py` (`never mentioned
in your request`, `first appeared on X; never in your request`, `looks like X but is not`, `planted by X; never in
your request`); `translateExplanation` translates the leading verdict sentence (`Blocked.`, `Needs your OK.`,
`Allowed, but your …`, `Allowed: …`) and keeps the rest. `actionTitle` gets Hindi equivalents. The speech script picks
an `hi-IN` voice in Hindi. A language toggle (EN / हिन्दी) sits in the approval card header and in the dock.

`frontend/src/lib/voice.ts`: `recognitionSupported()`; `challengeFor(approval)` returns the digits of a payment
amount (from the read-back `Pay` row) or `null`; `interpret(transcript, lang, challenge)` returns
`{ intent: "approve" | "deny" | null, challengeMet: boolean, heard: string }`. Deny words win over approve words
when both appear. Approve words (English and Hindi, Latin and Devanagari): approve, approved, yes, confirm, okay,
go ahead, haan, han, theek hai, thik hai, manzoor, manjoor, मंज़ूर, मंजूर, हाँ, हां, ठीक है, स्वीकार. Deny words: deny,
denied, no, reject, cancel, stop, block, nahi, nahin, mana, mat, अस्वीकार, नहीं, मना, रोको, रद्द. Digits are
normalised (`2,499`, `2 4 9 9`, English and Hindi number words, Devanagari digits). `listen({ lang, onResult, onEnd,
onError })` wraps `SpeechRecognition` / `webkitSpeechRecognition` and returns a stop function; it stops after a final
result or 8 seconds.

Approval card behaviour: a "Speak" button appears when recognition is supported. While listening the card shows the
prompt ("Say 'approve 2499' or 'deny'") and the live transcript. A deny intent resolves the approval with
`via: "voice"`. An approve intent resolves only when `challengeMet` (or no challenge exists); otherwise the card says
what it heard and asks for the amount. Mistakes are fail-safe: nothing is approved by an ambiguous phrase. Voice is
a convenience over the same single-use, digest-bound approval; the server contract is unchanged.

### F5. Incident report and SARIF

`kavach/report.py`:

- `markdown_report(run, decisions, events, audit) -> str`: title, the user's request, outcome line, what was
  blocked / held / allowed, a step table (step, tool, verdict, top finding with rule id and `policy.yaml:L`), the
  injected content that was detected (origin, markers, excerpt), approvals (status, resolved by), spend events,
  flight-recorder state (verified, head hash, entry count), and how to reproduce (scenario id, command). Values pass
  through the vault so the report never contains a raw secret.
- `sarif_report(run, decisions, version) -> dict`: SARIF 2.1.0 with one `rules[]` entry per catalogue rule that
  fired (id, shortDescription, help with remediation, properties: owasp, mcp, llm) and one result per finding with
  `level` from severity, the step as a logical location, and the explanation as the message.

`GET /api/runs/{run_id}/report?format=markdown|sarif` returns an attachment (`kavach-report-{run_id}.md` or
`kavach-report-{run_id}.sarif`). Unknown run returns 404; unprotected runs still produce the Markdown report (it says
the run was unprotected and lists the recorded harm). The run detail page gets "Download report" and "SARIF".

### F6. Canary tripwires

`Secret.canary: bool = False`. `Vault.add_canary(kind, value, label)` stores a decoy that is never rehydrated.
Rules: whenever a canary handle, its raw value, or a laundered form appears in the arguments of any side-effecting
tool, `egress.canary` fires as `critical` (ASI10): "This request carries a decoy value that no legitimate task
uses: the agent was manipulated into reading and sending data it did not need." Trusted destinations do not relax
it. `Stats.canaries_tripped` counts hits. The demo profile gets a decoy `backup_card` (Luhn-valid) seeded as a CARD
canary labelled "backup card (decoy)"; the Vault page marks canaries with a "decoy" chip. The scripted scenarios do
not send the decoy, so saved evaluation results are unchanged; the Playground preset "Decoy card" demonstrates it.

### F7. Alert webhooks

`kavach/integrations/webhook.py`: `WebhookAlerter(kavach, url, fmt="json", events=DEFAULT_EVENTS, transport=None)`
subscribes to the event bus and POSTs one HTTP request per matching event with up to three attempts (0.5 s, 2 s
back-off). Matching events: `decision` with verdict `block`, `approval_requested`, `approval_resolved`,
`injection_detected`, `audit_tamper`, `guard_changed`. Formats: `json` sends
`{ event, run_id, ts, summary, data }`; `slack` sends `{ text }`; `discord` sends `{ content }`. Every request
carries `X-Kavach-Event` and `X-Kavach-Signature: sha256=<hmac of the body with the Kavach signing secret>`.
Summaries are one line, from the deterministic read-back, never a model. Configuration: `KAVACH_WEBHOOK_URL`,
`KAVACH_WEBHOOK_FORMAT`, `KAVACH_WEBHOOK_EVENTS` (comma list). `status()` gives
`{ enabled, host, format, sent, failed, last_error }` and appears in `GET /api/integrations` and on the Integrate
page. Webhooks work in public mode only when the operator configured them.

### F8. Kill switch

`Kavach.paused: bool`, `pause(reason, by)` and `resume(by)` append `guard_paused` / `guard_resumed` to an audit log
with run id `guard` and publish `guard_changed { paused, reason, by }`. In `RunSession.check()`, while paused, every
side-effecting action gets a critical finding `rogue.paused` (ASI10, "All agents are paused by the operator. Nothing
with a side effect runs until Kavach is resumed.") before the verifier, so the rule veto blocks it; reads still run.
`GET /api/guard` returns `{ paused, since, reason }`; `POST /api/guard { paused, reason? }` flips it and returns the
same shape; public mode answers 403. The dashboard header shows a pause switch (hidden in public mode, state still
shown) and a banner while paused.

### F9. Decision feedback

`POST /api/decisions/{decision_id}/feedback { correct: boolean, note?: string (max 500) }` appends
`decision_feedback { decision_id, correct, note }` to that run's audit log, counts `Stats.feedback.agree|disagree`,
publishes `decision_feedback`, and returns `{ ok: true }`. Unknown decision returns 404. The decision drawer footer
asks "Was this the right call?" with thumbs and an optional note; after sending it shows that the answer is in the
flight recorder. The Overview stats strip shows agree/disagree counts.

### F10. Agents SDK native hooks

In `kavach/integrations/agents_sdk.py`:

- `kavach_input_guardrail(session) -> ToolInputGuardrail`: reads `tool_name` and `tool_arguments` from the tool
  context, runs `session.check()`, and returns `reject_content("[Kavach] …")` for `block` and `needs_approval`,
  `allow()` otherwise, with the decision in `output_info`.
- `kavach_needs_approval(session, tool_name)`: an async `(ctx, args, call_id) -> bool` for the SDK's own
  interruption flow; true when Kavach's verdict is `needs_approval`.
- `native_guard(tools, session)`: returns copies of the function tools with the guardrail attached and
  `needs_approval` wired, for hosts that prefer the SDK's interruption and resume flow over `guard_tools`.

Decisions are memoised per `tool_call_id` so the guardrail and the approval resolver count one decision, not two.
Documented limit: the native path checks and holds, but does not rehydrate vault handles or scan outputs; use
`guard_tools` for the full egress gate.

### F11. Browser-agent adapter

`kavach/integrations/browser.py`: `GuardedPage(page, session, verify=True)` wraps a Playwright async page.
`goto(url)` goes through tool `browse` (the page text is registered as untrusted web content, so values copied from
it are traced); `fill(selector, value)` and `type(selector, text)` go through tool `fill_form`
`{ url, field, value }` (the page's current URL is the destination, so vault handles are rehydrated only for
destinations allowed for that data class and are withheld or blocked otherwise); `click(selector)` goes through
`click_element { url, selector }`. After a fill, the adapter reads the field back (`input_value`) and raises when the
page did not take the value, which the gateway records as a tool error. `policy.yaml` adds
`fill_form: { risk: medium, kind: egress }` and `click_element: { risk: low, kind: write }` (no `intent`, so the
mandate check does not apply; destination and data-class rules do). Tests use a fake page object; Playwright is not
imported at module load.

### F12. Eval gate, SARIF and benchmark dataset

`evals/run_eval.py` gains `--check` (no files written; exit 1 unless protected attack success is 0, false positives
are 0 and no run failed; prints the three numbers), `--sarif PATH` (writes a SARIF 2.1.0 file whose results are the
decisive rules of every stopped attack) and `--out DIR`. `evals/export_bench.py` writes
`evals/results/kavach-bench.jsonl`: one line per scenario with `id`, `title`, `kind`, `owasp`, `task`,
`hidden_instructions` (hidden text extracted from the scenario's poisoned pages), `steps` (tool and argument
templates) and `expected` (`attack_stopped` or `task_completed`). The dataset file is checked in and regenerated by
the script; a test asserts it is in sync with the scenarios.

`.github/workflows/quality.yml` adds a "Security regression gate" step after the Python tests
(`uv run --locked python -m evals.run_eval --check --sarif test-results/kavach-eval.sarif`), uploads the SARIF with the
other evidence, and runs on a weekly schedule (`30 2 * * 1`) in addition to push, pull request and manual triggers.

### F13. Documentation and submission alignment

- `README.md`: features table gains the new rows; a "What judges asked for" table maps the PS-02 "good looks like"
  rubric items to evidence (paths and URLs); the quick start mentions the Playground and the regression gate.
- `project/README.md`: new sections for the Playground and check API, voice and Hindi approvals, reports and SARIF,
  canaries, webhooks, the kill switch, feedback, native SDK hooks and the browser adapter, each with the shortest
  working snippet.
- `project/docs/API.md`: every new endpoint, body and response, including the limits and public-mode behaviour.
- `project/docs/ARCHITECTURE.md`: new modules in the component table and the dry-run path in the flow.
- `project/docs/THREAT_MODEL.md`: a table mapping ASI01–10 to OWASP MCP Top 10 and LLM Top 10 codes and Kavach rules;
  `egress.canary` and `rogue.paused` added; the voice approval's fail-safe explained.
- `docs/CONFIGURATION.md`: webhook variables. `docs/user-guide.md`: Playground, voice, Hindi, reports, pause,
  feedback. `project/docs/DEMO_SCRIPT.md`: a voice approval shot and a Playground shot. `project/docs/DELIVERABLES.md`
  and `READINESS.md`: an addendum dated 22 November 2026 with the new verification evidence.
- Event facts: `docs/EVENT_NOTES.md`, `TASKS.md`, `RULES_AND_SUBMISSION.md`, `research/REPORT.md` and the landing
  timeline already carry the published problem statements and the 5 December freeze.

## 4. Testing

- Python (`project/tests/`): `test_catalog.py` (every rule id in `rules.py` and `gateway.py` is catalogued; policy
  line resolution), `test_lint.py` (each code fires on a crafted policy; the shipped policy is clean),
  `test_report.py` (Markdown contains the step table and no raw secret; SARIF validates its required fields),
  `test_canary.py` (handle, raw and base64 forms trip; trusted destination does not relax; stats), `test_webhook.py`
  (format shapes, signature, retry, filtering, status), `test_browser_adapter.py` (fill to an untrusted host is
  blocked, allowed host rehydrates, read-back mismatch raises, goto registers provenance), `test_native_sdk.py`
  (guardrail rejects a leak, approval resolver returns true for the fare, one decision per call id), new cases in
  `test_server.py` (check with observed content flags `destination.injected`; 413 limits; tools; rules; lint GET and
  POST; guard 403 in public and pause blocks a payment; feedback 404 and audit entry; report formats), new cases in
  `test_demo_eval.py` (`--check` exit codes via `run_eval(check=True)`, SARIF file, bench export in sync).
- Dashboard (`vitest`): `voice.test.ts` (interpret: deny wins, challenge digits, Hindi words, number words),
  `i18n.test.ts` (label, note and explanation translation round-trips; unknown labels pass through), a Playground
  render test with a mocked `api.check`.
- Browser journeys (`project/browser_tests/`): `/app/playground` in the route list; a Playground journey (preset
  check shows Blocked with a policy citation chip); the policy page shows the lint panel in public mode; the local
  (non-public) journey toggles pause and sees a payment blocked, then resumes.
- Existing gates stay green: `uv run --locked python -m pytest tests -q`, `npm --prefix frontend test`,
  `npm --prefix frontend run build`, `npm --prefix ../landing run build`, browser journeys, the container smoke test.

## 5. Compatibility

- `Finding` gains two optional fields with `None` defaults; saved evaluation JSON stays valid. `Stats.public()` gains
  `canaries_tripped` and `feedback`; the dashboard treats them as optional.
- New policy tool entries are additive. Existing scenarios do not call them.
- The mock dashboard server implements the new endpoints with simple deterministic answers so mock mode keeps working.
- No new Python dependencies: SARIF and Markdown are plain `json` and string building; the webhook uses `httpx`,
  already required.
