# Submission and operator handoff

## Information still to record

1. **HackIndia team repository and final submission rules.** Record the organizer-provided repository URL, accepted
   submission format, deadline, judging criteria and submission receipt. The [archived event notes](../../docs/EVENT_NOTES.md)
   distinguish published facts from items that still need organizer confirmation.
2. **Team name.** The registered members are Aditya Arnav (`Hydra-Of-Malice`), Aditi Akansha 0213, Genziitian and
   Pallab Das (`PDGamerSG`). A separate registered team name has not been recorded here.
3. **Final video and pitch deck.** The shot list is `docs/DEMO_SCRIPT.md`. Teammates own the recording/deck; attach
   their final files or links and add the demo-video link to the README before submission.
4. **Hosted smoke check.** The README and deployment configuration already contain Vercel/Lightsail URLs. Verify
   those URLs and the current deployed revision before submission. Render is an alternative blueprint, not a
   required account or an assumed deployment blocker. This offline QA pass did not deploy or probe external hosts.
5. **Optional real integrations.** An operator must verify working OpenAI/Azure credentials for live mode and, if
   wanted, create/configure a Telegram bot and pair a chat. A token is not needed for the public scripted demo.
   Put secrets only in the ignored `.env` or host secret settings (Render: service → Environment, the keys listed
   in `render.yaml`). Since 22 November 2026 the hosted demo accepts the same secrets: `KAVACH_OPERATOR_TOKEN`
   unlocks the live model, kill switch, policy edits and Telegram pairing for the team on the public URL. Offline
   tests use local doubles and do not prove the current account, bot token or remote delivery works.

## Agreed scope and remaining boundaries

| Item | Current scope |
|---|---|
| Models | `.env.example` selects `gpt-6.1-sol` for `KAVACH_AGENT_MODEL` and `gpt-5.6-sol` for `KAVACH_JUDGE_MODEL`. Unset agent/judge overrides fall back to `KAVACH_MODEL` (default `gpt-5.6-sol`). Azure takes precedence when fully configured; local offline mode needs no key. Checked-in model benchmarks are historical evidence. |
| Hosting | Existing Vercel landing/dashboard plus Lightsail API configuration; Render/Docker alternative available. One API process is required. |
| Public mode | `KAVACH_PUBLIC=1`: visitors get scripted runs, manual web approvals and a read-only policy; a configured `KAVACH_OPERATOR_TOKEN` unlocks everything per caller, `KAVACH_PUBLIC_MODEL_RUNS` gives visitors a daily live-model allowance, `KAVACH_MODEL_DAILY_CALLS` caps judge calls. The free Render instance has no disk, so edits and logs reset on deploy. |
| Identity and demo data | Synthetic traveler profile with checksum-valid test identifiers. It is not a real payment, mail, or booking integration. |
| Telegram | Local fake-Bot-API coverage includes pairing, same-chat authorization, approval/denial, pending delivery and expiry. Real delivery remains an operator check. |
| Voice | Spoken read-back uses the browser's speech synthesis and on-screen buttons. No microphone command flow or voice authentication is implemented. |
| Inter-agent authentication | Protected demo adapters sign after approval; receivers validate HMAC, context, freshness and single-use nonces. `requires_signature` alone is a peer allowlist. Replay state is in memory. |
| Computer use | A real model-driven browser/computer-use agent remains on hold. Browser journey tests exercise the site as QA; they do not implement that product feature. |
| Production tenancy/recovery | No user authentication, durable live-run/approval recovery or multi-worker coordination. Audit/key files, pairing, saved policy and runtime eval reports persist; other state is process-local. |
| Testing | Locked offline Python, dashboard and Chromium checks are defined in CI. Actual CI completion is established by its run, not by the presence of the workflow file. |
| License | MIT |

No other external account or secret is required to run the shipped scripted prototype and its local tests. For
feature evidence and limitations, see `docs/DELIVERABLES.md`, `docs/API.md`, and the QA reports.
