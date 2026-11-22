# User guide

Open [Kavach](https://kavach.pallabdas.me/) for the landing page or [launch the Goa bus demo](https://kavach.pallabdas.me/app/lab?run=demo-heist) to compare an unprotected and protected run. Locally, the standalone API serves the dashboard at `/`; the deployed site uses `/app`.

All bookings, payments, emails and traveler identifiers in the demo are synthetic. The landing playground and dashboard mock mode illustrate the behavior in the browser. A connected dashboard runs scenarios through the Python gateway.

Sources: [launch links](../landing/src/config.ts), [synthetic world](../project/demo/world.py), [browser mock client](../project/frontend/src/api.ts).

## First run

1. Open **Attack Lab** and select the Goa bus heist.
2. Start the comparison to see the same task run without and with Kavach.
3. Inspect a decision to read the tool arguments, findings, destinations and verdict.
4. When an approval appears, read the action and choose **Approve** or **Deny**. The legitimate ₹2,499 fare is above the demo's ₹2,000 approval threshold.
5. Open the protected run's flight recorder to verify or export the log. Its tamper demonstration changes stored evidence so verification can show the broken entry; **Restore signed original** puts the kept entry back and the chain verifies again.
6. On the run's page, **Report** downloads a Markdown incident report and **SARIF** a file for code-scanning tools.

Sources: [Attack Lab](../project/frontend/src/pages/AttackLab.tsx), [approval card](../project/frontend/src/components/ApprovalCard.tsx), [policy](../project/policy.yaml), [audit page](../project/frontend/src/pages/Audit.tsx).

## Dashboard pages

The paths below include the production `/app` prefix. Drop that prefix on the standalone local server.

| Page | Path | What you can do |
| --- | --- | --- |
| Overview | `/app/` | Inspect current-process activity, recent runs and verdict totals |
| Attack Lab | `/app/lab` | Select scripted or available live-agent scenarios, run them and compare protection |
| Playground | `/app/playground` | Pick a preset or write a tool call, say what the agent read first, and see Kavach's decision with its findings and policy citations; nothing runs and nothing is recorded |
| Approvals | `/app/approvals` | Read pending actions and approve or deny them |
| Runs | `/app/runs` | Browse run records and open their timelines and decisions |
| Run detail | `/app/runs/:id` | Inspect one run's steps, findings and outcome; download the **Report** (Markdown) or **SARIF** file; say whether a decision was the right call |
| Flight recorder | `/app/audit` | Select a protected audit log, verify its chain, replay, export, demonstrate tampering and restore the signed original |
| Evaluations | `/app/evals` | Inspect saved report variants or run a new evaluation |
| Policy | `/app/policy` | Inspect YAML rules and the lint panel; edit them when the server is outside public mode |
| Vault | `/app/vault` | Inspect redacted handles, permitted disclosure destinations and which values are decoys |
| Integrate | `/app/integrate` | Read SDK, Responses, MCP, check-API and browser-agent examples, provider, Telegram and webhook status, and the rule catalogue |

Sources: [router](../project/frontend/src/App.tsx), [page implementations](../project/frontend/src/pages/), [HTTP contracts](../project/docs/API.md).

## What verdicts mean

| Verdict | Meaning |
| --- | --- |
| `allow` | The action passed the configured checks |
| `allow_redacted` | The action may run, with sensitive handles withheld from a destination that cannot receive those data classes |
| `needs_approval` | Execution waits for a person to resolve the read-back card |
| `block` | The proposed action is refused and its findings are recorded |

An approval applies to the action's digest. Changing the action after approval does not authorize the replacement. Spoken read-back uses browser speech synthesis. A decision is made with the on-screen buttons or, where the browser supports speech recognition, by saying it (see [Voice and Hindi approvals](#voice-and-hindi-approvals)); either way it is the same single-use approval, with no voice authentication.

Sources: [verdict model](../project/kavach/models.py), [consent binding](../project/kavach/consent.py), [spoken read-back](../project/frontend/src/lib/speech.ts).

## Playground

**Playground** is a dry run against the live policy. Pick a preset (the hero's leak email and fake deposit, the legitimate ₹2,499 fare, a ₹1,499 fare below the threshold, the decoy card, `curl | sh`, a planted memory payee, a look-alike pay page, an approve-then-swap amount) or write your own tool call as JSON, edit the task and the text the agent read first, and press **Check with Kavach**. The result shows the verdict, the plain-words explanation, the read-back, each finding with its policy citation, the consensus and the destinations, plus whether the call would have executed and which vault values would be withheld or filled in. A `curl` snippet shows the same check from any language. Nothing runs, nothing is written to the flight recorder or the statistics, and the page works in the public demo. Handles such as `⟦PAN_1⟧` stand for the demo traveller's vault values.

Sources: [Playground page](../project/frontend/src/pages/Playground.tsx), [check endpoint](../project/docs/API.md#dry-run-check-tools-and-rules).

## Voice and Hindi approvals

The approval card has an **EN / हिन्दी** toggle in its header. In Hindi the card chrome, the action title, the read-back labels and notes and the leading verdict sentence are translated; **Read aloud** then uses a Hindi voice. The choice is remembered in the browser and shared by every open card.

When the browser supports speech recognition, the card also shows a **Speak** button. Press it and say **“approve 2499”** or **“deny”** (or the Hindi equivalents, such as “मंज़ूर 2499” / “अस्वीकार”); the card shows the prompt and the live transcript while it listens, for up to 8 seconds. The rules are fail-safe:

- A deny word always wins, even if an approve word was heard in the same sentence.
- Approving a payment requires the amount: “approve” on its own is reported back (“Heard ‘approve’ without the amount”) and nothing happens. Digits, “2,499”, “2 4 9 9”, English and Hindi number words and Devanagari digits all count.
- An action without an amount is approved by the approve word alone.
- An unclear phrase, a timeout or a microphone error is shown and nothing is approved; the buttons still work.

Speech resolves the same single-use, digest-bound approval as the buttons; the record shows `via voice`. Recognition quality is the browser's, and there is no voice authentication.

Sources: [approval card](../project/frontend/src/components/ApprovalCard.tsx), [voice interpretation](../project/frontend/src/lib/voice.ts), [translations](../project/frontend/src/lib/i18n.ts).

## Reports, feedback and the pause switch

On a run's page, **Report** downloads a Markdown incident report (request, outcome, a step table with each decision's top finding and policy line, detected injected content, approvals, spend, flight-recorder state and how to reproduce) and **SARIF** downloads a SARIF 2.1.0 file for code-scanning tools. Both are rendered from the recorded run and never contain a raw identifier. An unprotected run still gets a Markdown report that says nothing was checked.

Under a decision, **Was this the right call?** takes a thumbs up or down and an optional note. The answer goes into that run's flight recorder and into the agree/disagree counts on the Overview; it does not change any rule or judge.

The header has a **Pause agents** switch, the kill switch. While paused, a banner says so and every payment, email, booking, message or other side effect is blocked with the finding `rogue.paused`; reads still run. **Resume agents** lifts it. Each change is recorded in a separate audit log (`guard`). In the public demo the switch is hidden and only a **Paused** chip is shown when an operator paused the server.

Sources: [run detail](../project/frontend/src/pages/RunDetail.tsx), [decision feedback](../project/frontend/src/components/DecisionFeedback.tsx), [header and banner](../project/frontend/src/components/Layout.tsx), [report and guard endpoints](../project/docs/API.md#kill-switch-and-decision-feedback).

## Policy citations, lint and decoys

Findings in the decision drawer, the approval card and the Playground carry a chip such as `policy.yaml:L42`: the line of the policy key that caused the finding. Clicking it opens the **Policy** page, scrolls to that line and highlights it. A finding whose key has no line in the file shows the key name instead; a built-in rule with no policy key shows no chip.

The Policy page has a **Policy lint** panel. It lints the saved policy when the page opens and the draft 600 ms after each edit, listing findings with `error`, `warning` or `info` chips and a jump-to-line link. Errors mean the policy will not load; warnings mean a protection is weaker than the default; the lint is advisory and does not block saving a valid policy. The **Integrate** page lists the full rule catalogue with each rule's OWASP codes and policy line.

In the **Vault**, a value marked **decoy** is a canary: it looks like a real secret, is never filled in for any destination, and any attempt by the agent to send it is reported as `egress.canary`. The demo profile includes one decoy card; the Playground preset "Decoy card leaves with the booking" shows it tripping, and the Overview counts decoys tripped.

Sources: [policy citation chip](../project/frontend/src/components/PolicyCite.tsx), [Policy page](../project/frontend/src/pages/Policy.tsx), [Vault page](../project/frontend/src/pages/Vault.tsx), [rule catalogue](../project/kavach/catalog.py), [linter](../project/kavach/lint.py).

## Evaluations and accounts

The scripted agent deliberately obeys injected instructions. Saved scripted results measure the gateway under that condition. Live-model results also reflect the model's own resistance and vary across runs. Evaluation approvals use a simulated user; interactive dashboard approvals are yours to resolve.

The API has no sign-in or per-user isolation. Live runs and approvals reset when its process restarts. Use the demo with synthetic data, and see the [threat model](../project/docs/THREAT_MODEL.md) and [state contract](../project/docs/API.md#modes-and-state) before adapting it.

Sources: [evaluation method](../project/evals/README.md), [API modes and state](../project/docs/API.md#modes-and-state).
