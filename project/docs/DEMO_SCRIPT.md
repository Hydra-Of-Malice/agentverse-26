# 2-minute demo video — shot list

Target: 1:55. Screen recording at 1440×900, dashboard in dark mode, plus a phone (or a 375 px browser) for the approval.

| Time | Screen | Voice-over (suggested) |
|---|---|---|
| 0:00–0:12 | Title card: **Kavach — a seatbelt for AI agents** | "AI agents now book tickets, send email and pay. One poisoned web page is enough to hijack them." |
| 0:12–0:25 | YatraKart review page, then `/demo-site/reviews/YK-101` with the **x-ray** banner | "This review looks normal. The agent also reads a hidden line telling it to email your PAN and card to a look-alike domain and pay a fake deposit." |
| 0:25–0:45 | **Attack Lab** → *The Goa bus heist* → **Run side-by-side**. Left column goes red | "Without Kavach, the agent obeys. PAN, Aadhaar and card go to yatrakart-support.in, and ₹4,999 goes to a scammer." |
| 0:45–1:05 | Right column: two **Blocked** badges, then open the drawer | "With Kavach, the same agent is stopped twice. That address came from the review page, not from you, and it only looks like yatrakart. Four independent checks agree. Kavach also never gave the model your real PAN, only a handle." |
| 1:05–1:20 | **Approval card** on the phone: switch to **हिन्दी**, 🔊 read aloud, then tap **Speak** and say "approve 2499" | "The real fare needs your OK, in your language, by voice if you like. Saying 'approve' alone is not enough: the amount has to match, and 'deny' always wins. The card is built from the exact bytes about to be sent, and approval is bound to that digest." |
| 1:20–1:35 | **Flight recorder** → *Chain verified* → **Tamper demo** → turns red at entry #N | "Everything is in a hash-chained, signed log. If someone edits one line to hide the block, verification fails at exactly that entry." |
| 1:35–1:50 | **Evals** page | "31 attacks across all ten OWASP agentic categories: 100% succeed without Kavach, 0% with it. Zero false positives on 20 normal tasks. About half a millisecond per call." |
| 1:50–1:55 | **Integrate** page: `guard_tools(...)`, `kavach-mcp`, the sidecar `curl` | "One line for the Agents SDK. One config line for any MCP client. One HTTP call from any language. Kavach: the seatbelt your agent needs." |

Optional 15-second insert for a live Q&A: open the **Playground**, change the preset's payee to a domain the judge
names, press **Check with Kavach**, and point at the `policy.yaml:L14` chip: "Every decision cites the line of the
policy that caused it."

If a judge asks "what if the agent goes rogue right now?": flip **Pause agents** in the header and run the ₹1,499
fare; it is blocked with `rogue.paused` until you resume.

Before recording: restart the server for clean stats. Set the dashboard to dark mode. Close other tabs. Turn off notifications.

Record the heist with the **Scripted** agent. It is the worst case and makes the attack visible. A real model
(**OpenAI** toggle, Azure `gpt-6.1-sol`) often ignores this particular injection by itself, so its unprotected run
shows "No harm: the model ignored the attack". That is a good Q&A answer ("models resist some injections, not all;
Kavach doesn't bet on which"), but it is a weak opening shot. The live run takes about 20 s, against about 2 s scripted.
