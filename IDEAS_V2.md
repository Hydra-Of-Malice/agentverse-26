# AgentVerse '26 — Ideas v2 (built on what you already make)

Written 30 Oct 2026. Replaces the generic list in `IDEAS.md`.

> ⚠️ **Before anything goes into the public HackIndia repo:** most of your agent-safety patents are **unfiled and
> confidential**. Building their *claimed mechanisms* in a public repo is a public disclosure and would destroy their
> novelty in India. Two of them are safe to show publicly: *Audit Report Quality Evaluator* (filed 12 Aug 2026, Form 9
> early publication) and *Trust-Aware Inference Orchestration* (listed as published). For everything else, either file a
> provisional first or build only the generic version described below. This file names patents but discloses none of
> their claims.

---

## 1. What your repos say about you

Across 87 repos, three threads stand out:

| Thread | Repos | What it means for a hackathon |
|---|---|---|
| **Trust and safety plumbing for AI agents** | consent binding, spend quarantine for agent payments, egress gate for agent tool traffic, delegation provenance, least-privilege policy synthesis, snapshot-forked agent testing, scam-call interlock, AgentFlow (approve risky steps + audit log) | Deep, rare expertise. Almost no other team at AgentVerse has it. |
| **Memory and answers with evidence** | Kyun, Minutes (FalkorDB/Neo4j), Who Said What, Medical-OCR ("flagged, never guessed") | You already build the "cite it or refuse" pattern that OpenAI Build Week winners were praised for. |
| **India-first, practical builds** | Voice Clone Studio (Hinglish), Society Maintenance, AgentFlow (₹, IST), MedRail (x402), SketchUp-ChatGPT MCP | You ship real, usable things with good READMEs. |

**Your weakness at hackathons:** you re-use the same core (Minutes / Who Said What / Kyun) across several events, and
your trust work stays hidden in confidential repos. AgentVerse is the place to bring the trust work out, in a safe,
generic form.

**Already committed elsewhere (do NOT reuse here; HackIndia expects original work made during the event):**
Reporter-to-Release (Switch, 4–7 Nov), Kyun (hackFront), Minutes (Graph Hacks / Neo4j), DealerWatch (Azentio).

---

## 2. What is winning agent hackathons in 2026

| Event | Winner | Pattern |
|---|---|---|
| OpenAI Build Week (Aug 2026, ~47k entrants) | **veTriage**: vet-clinic intake, already piloted | A narrow real user; the agent supports decisions without making them |
| ″ | **Sentinel** (2nd, Dev Tools): scans MCP servers for security flaws, mapped to the OWASP Agentic Top 10 | Agent security is now a winning category |
| ″ | **Mechanica / ResearchOS / OpenCounsel**: cite evidence or decline | "Cite it or refuse" |
| ″ | **Pulse, Dấu, AirBridge** | Deterministic code for the critical part, the model only for interpretation |
| ″ | **Bander** (finalist): families preview what an AI assistant will do before it acts | Preview before acting |
| AI Tinkerers × OpenAI "Agents, Everywhere" (Sep 2026, ~700 entries) | 1. **Sidekick** (meeting teammate that makes docs and slides live) · 2. **Arto** (agents run a simulated Paris Metro on Arduino, Codex SDK) · 3. **ScreenMate** (browser agent fills forms, **pauses for approval** on sensitive choices) | Agents that *act*, where something visible happens, with a human gate |
| OpenAI Codex hackathon (Feb 2026) | **OpenCortex**: a continuously running research agent system | Always-on agents with an evaluation layer |
| OpenAI DevDay (29 Sep 2026) | Themes: "agents that take on ongoing responsibilities", Agents API + **computer use**, MCP Events | Build with these, since the judges will have just seen them |

**The winning formula:** a narrow real user, plus an agent that *does* something visible, plus a human approval gate,
plus deterministic checks, plus "cite it or refuse", demoed with one dramatic moment.

---

## 3. Ideas, ranked

### 🥇 1. **Kavach** — a seatbelt for AI agents *(recommended)*
**One line:** a drop-in gateway every OpenAI agent's tool calls pass through. It shows you what the agent is about to
do, blocks prompt-injection exfiltration, caps spend, and keeps a tamper-evident flight recorder you can replay.

**Why it's not boring:** the demo is a heist. A shopping/booking agent (Agents API + computer use, GPT-6.1 Terra)
visits a poisoned web page that tells it to email your Aadhaar and card details to an attacker. Without Kavach the leak
happens on screen; with Kavach, the outbound call is frozen and you get a plain-language card ("The agent wants to send
your PAN to `x@evil.in`. This was never part of your request."). One tap blocks it, and the flight recorder shows how
the injection entered.

**What's in it (generic, safe-to-publish versions):**
- MCP proxy plus an Agents SDK hook: every tool call is intercepted before it runs.
- **Preview-before-act** diff cards in a web UI, or in WhatsApp/Telegram for approvals.
- Policy rules in YAML (spend cap ₹, allowed domains, PII never leaves). Deterministic checks first; the model only
  explains *why*.
- PII detection for Indian identifiers (Aadhaar, PAN, UPI ID, IFSC) with redaction on egress.
- A hash-chained audit log, "replay this run", and an export for the judges.
- **Verifier via your published Trust-Aware Inference patent:** risky actions are judged by multi-model consensus.
  You can say "built on our published patent" on stage.
- An eval table: 30 attack pages (OWASP Agentic Top 10 categories) → % blocked, false-positive rate, added latency.

**Why it wins here:** it plays straight to the TCS quality-engineering judge and the 100x.bot browser-agent judge, and
the agent-security category just placed at OpenAI Build Week (Sentinel). Of 42 real May-edition repos, none did agent
security. It also uses the newest OpenAI features (Agents API, computer use, MCP).

**Risk:** keep it generic. No novel claim mechanics from the unfiled patents (consent binding, spend quarantine,
egress gate) unless you file provisionals first.

---

### 🥈 2. **Munshi** — an always-on back-office agent for a kirana/SMB, on WhatsApp
**One line:** the "Dots" idea from DevDay, for an Indian shop owner. It runs in the background, reads order and invoice
photos as they arrive, keeps the khata (ledger), chases dues with UPI payment links, and reminds you about GST dates.
Every money-moving step waits for a thumbs-up on WhatsApp.

**Builds on:** AgentFlow (planner, approve risky steps, audit log, ₹/IST) and DriftWatch's change detection, reused
as ideas, rewritten fresh.
**OpenAI:** GPT-6.1 Terra vision for invoice photos (OpenAI's own headline Terra use case), Agents SDK, MCP-Events-style
triggers, Realtime for a Hinglish voice note ("aaj kitna udhaar baaki hai?").
**The demo moment:** forward 5 messy WhatsApp photos → a ledger appears → Munshi drafts 3 payment reminders → you approve
2 → the UPI links are sent. "Yesterday you would have spent 40 minutes on this."
**Why it wins:** a narrow real user, visible action, a human gate, and a strong story for the growth judge.

---

### 🥉 3. **Line Pe Hoon** — an agent that waits on hold so you don't have to
**One line:** tell it "get my bank to reverse the double debit". It calls the helpline (Realtime API over SIP), works
through the IVR menu, waits on hold, explains the issue with your documents, and patches you in only when a human
agent picks up. Afterwards it sends you a cited summary of what was promised and the ticket number.

**Builds on:** Who Said What (speaker-labelled transcripts) for the call record, and the Voice Clone Studio Hinglish
work. **Do not** clone voices for calls: the agent must announce that it's an AI assistant calling on your behalf.
**The demo moment:** a live call to a mock IVR you host ("press 1 for…"). The agent navigates it, holds, and then your
phone rings: "A human from HDFC is on the line, connecting you."
**Why it wins:** everyone in India has suffered this. It's a voice agent (an explicitly suggested build), and it's fun.
**Risk:** phone-line costs, plus legal and consent issues with automated calls. Demo against your own mock IVR, and
show real calls only with consent.

---

### 4. **Pehle Socho** — a family guardian against "digital arrest" scams *(high impact; check the patent overlap)*
**One line:** an elderly parent forwards a suspicious call recording or WhatsApp video to the family's guardian agent.
It checks the script against known scam patterns, verifies the claims (is this a real CBI/customs number? does this
case exist?), cites what it found, and alerts the family before any money moves.
**Caution:** this sits next to your unfiled *Scam-Call Coercion Interlock* patent. Build only the after-the-fact
"forward and check" version, with no in-call OS hooks or payment holds, or file the provisional first.

---

## 4. How I'd improve your existing projects (for their own events)

| Project | Biggest upgrade |
|---|---|
| **Reporter-to-Release** | Add a public "bug status" page that each reporter sees, plus an eval: bugs reproduced / fixed / confirmed over N seeded bugs. Judges love a number. |
| **AgentFlow** | It simulates execution today. Wire one real rail (a UPI deep link or a sandbox payment), and show a spend-cap breach being blocked. |
| **DriftWatch** | Package it as an MCP server so any agent can ask "did this vendor page change since I last read it?". That gives it a ready-made AI-agent angle for future events. |
| **Who Said What** | It has been used in 3 events already. Freeze it as a library and stop re-pitching it as the main project. |
| **Medical-OCR** | It is research only so far. Ship the smallest slice (lab-report PDF → table with flagged cells) before pitching it again. |
| **Society Maintenance** | Add an agent that triages photo complaints, assigns vendors and chases SLA breaches. It's an easy entry for future "AI for real world" tracks. |

---

## 5. Recommendation

Build **Kavach**. It is the only idea that uses your rarest skill, hits two judges directly, follows a category OpenAI
just rewarded, and has a dramatic 2-minute demo. **Munshi** is the safer, more "India impact" fallback.

Next step after you pick: a 1-page scope (user, demo script, eval plan, stack) in `project/SCOPE.md`, then the build.

## Sources
- [OpenAI Build Week winners](https://developers.openai.com/blog/build-week-winners)
- [Codex hackathon winners (OpenAI Devs on X)](https://x.com/OpenAIDevs/status/2019902197199434190) · [Rippletide: winning the Codex hackathon](https://www.rippletide.com/resources/blog/winning-the-openai-codex-hackathon-moving-from-outputs-to-outcomes-the-decision-layer)
- [Agents, Everywhere (AI Tinkerers)](https://luma.com/66qm5unt), with winners from a [LinkedIn post](https://pe.linkedin.com/in/yovel-quino) (unofficial)
- [AGENTX 2026, Vasavi College](https://telanganatoday.com/vasavi-college-hosts-agentx-2026-24-hour-multi-agent-ai-hackathon)
- [OpenAI DevDay 2026 recap](https://openai.com/index/devday-2026-recap/)
- Your repos: github.com/Hydra-Of-Malice (READMEs read 30 Oct 2026)
