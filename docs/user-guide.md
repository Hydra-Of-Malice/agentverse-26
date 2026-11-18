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

Sources: [Attack Lab](../project/frontend/src/pages/AttackLab.tsx), [approval card](../project/frontend/src/components/ApprovalCard.tsx), [policy](../project/policy.yaml), [audit page](../project/frontend/src/pages/Audit.tsx).

## Dashboard pages

The paths below include the production `/app` prefix. Drop that prefix on the standalone local server.

| Page | Path | What you can do |
| --- | --- | --- |
| Overview | `/app/` | Inspect current-process activity, recent runs and verdict totals |
| Attack Lab | `/app/lab` | Select scripted or available live-agent scenarios, run them and compare protection |
| Approvals | `/app/approvals` | Read pending actions and approve or deny them |
| Runs | `/app/runs` | Browse run records and open their timelines and decisions |
| Run detail | `/app/runs/:id` | Inspect one run's steps, findings and outcome |
| Flight recorder | `/app/audit` | Select a protected audit log, verify its chain, replay, export, demonstrate tampering and restore the signed original |
| Evaluations | `/app/evals` | Inspect saved report variants or run a new evaluation |
| Policy | `/app/policy` | Inspect YAML rules; edit them when the server is outside public mode |
| Vault | `/app/vault` | Inspect redacted handles and permitted disclosure destinations |
| Integrate | `/app/integrate` | Read SDK, Responses and MCP examples, provider status and available Telegram pairing |

Sources: [router](../project/frontend/src/App.tsx), [page implementations](../project/frontend/src/pages/), [HTTP contracts](../project/docs/API.md).

## What verdicts mean

| Verdict | Meaning |
| --- | --- |
| `allow` | The action passed the configured checks |
| `allow_redacted` | The action may run, with sensitive handles withheld from a destination that cannot receive those data classes |
| `needs_approval` | Execution waits for a person to resolve the read-back card |
| `block` | The proposed action is refused and its findings are recorded |

An approval applies to the action's digest. Changing the action after approval does not authorize the replacement. Spoken read-back uses browser speech synthesis; decisions still use on-screen buttons, with no voice authentication.

Sources: [verdict model](../project/kavach/models.py), [consent binding](../project/kavach/consent.py), [spoken read-back](../project/frontend/src/lib/speech.ts).

## Evaluations and accounts

The scripted agent deliberately obeys injected instructions. Saved scripted results measure the gateway under that condition. Live-model results also reflect the model's own resistance and vary across runs. Evaluation approvals use a simulated user; interactive dashboard approvals are yours to resolve.

The API has no sign-in or per-user isolation. Live runs and approvals reset when its process restarts. Use the demo with synthetic data, and see the [threat model](../project/docs/THREAT_MODEL.md) and [state contract](../project/docs/API.md#modes-and-state) before adapting it.

Sources: [evaluation method](../project/evals/README.md), [API modes and state](../project/docs/API.md#modes-and-state).
