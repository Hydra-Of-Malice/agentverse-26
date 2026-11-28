# AgentVerse '26 (Supported by OpenAI) — Research Report

Compiled 30 Oct 2026 (Day 1 of hacking). Sources: HackIndia's public API (`hackindia.org/api/hackathons/{id}`), the event page, HackIndia's public GitHub org (`HackIndiaXYZ`, ~13.8k team repos), Internshala listing, OpenAI DevDay 2026 recap + GPT-6.1 Terra launch post. Raw data is in [`data/`](data/).

---

## 1. The event — everything published so far

| Field | Value |
|---|---|
| Name | AgentVerse' 26 (Supported by OpenAI) — HackIndia event id **47** |
| Organiser | HackIndia (operated by CSharp Inc. / C# Corner) |
| Mode | Online / virtual |
| Hacking | **30 Oct 2026 00:08 IST → 30 Nov 2026 00:08 IST** (i.e. submit by the night of **29 Nov**) |
| Registration | 22 Sep → 26 Oct 2026 (closed). ₹100 per member |
| Registered | 1,156 builders / 1,040 teams (cap 10,000) |
| Tracks (tags) | AI · AI Agents & Automation · GenAI |
| Problem statements | **"Tracks and problem statements releasing soon"** — not published yet (API fields `track_prizes`, `judging_criteria`, `rules`, `schedule` are all empty) |
| Suggested builds | research agents, voice agents, workflow automation, RAG systems, MCP integrations |
| Team size | not set (`team_size_min/max = null`) |
| Platform requirements | GitHub profile **required**, institution **required**, **team repo required** (HackIndia creates it in the public `HackIndiaXYZ` org) |
| Contact | +91 9910125804 · WhatsApp group linked on page · X/LinkedIn/Instagram `@HackIndiaXYZ` |

### Prizes (the page is inconsistent — verify)
- Headline "prize_pool": **$13,000 (OpenAI credit)**; description says **₹5,000+ cash pool**
- **$12,500 OpenAI credits** total; **$50 API credits per eligible team**
- 30,000 Sharp Tokens to 3 winning teams (HackIndia/C# Corner's token)
- 3× Stirae Pro (3 months, Apple-silicon Mac only)
- Internship connects; **top teams invited to the HackIndia National Finale, Delhi NCR**; certificate of participation

### Judges
| Judge | Role | What they'll likely value |
|---|---|---|
| Mahesh Chand | Founder & CEO, C# Corner (HackIndia's parent) | dev-community value, polish |
| Avneesh Aryan | Director, HackIndia | the HackIndia rubric (below) |
| Saumya Smriti | — | — |
| Abhishek Bora | Head of Digital Growth | growth / business impact |
| **Gopi Rajendran** | AI-Powered **Quality Engineering**, TCS | reliability, testing, evals |
| Rohit Gupta | ThinkVerse Pvt Ltd | — |
| **Dax Abraham** | Business Head, **100x.bot** (browser-automation agents) | agents that *act* in real software |

---

## 2. Past editions & what HackIndia rewards

HackIndia has run ~40 events (full list: `data/hackindia-events/INDEX.tsv`). The direct predecessor and closest siblings:

| Event | Dates | Notes |
|---|---|---|
| **AI Agents Hackathon 2026** (id 18) — *the previous edition of this event* | 15 May → 15 Jun 2026, finale 25 Jun | 637 builders. Tracks: AI Agents & Autonomous Systems; Conversational & Voice; GenAI (LLMs, RAG, multi-agent); AI for Healthcare; AI for Finance & Productivity; AI Dev Tools & Infra; Open Innovation. Sponsor tracks: Adaption "Adaptive Data" ($2k, low-resource Indian languages) + Sharp Economy (20k/10k/5k tokens) |
| Conversation AI Hackathon 2026 (id 21) | Apr → May 2026 | $10k sponsor PS (Proxa Labs real-time avatar, <300 ms lip-sync). Rubric: realism 40 / completeness 30 / integration 20 / code 10 |
| AI-First Startup Hackathon (id 23) | Sep → Nov 2026 | Rubric: AI-first execution 25, product 20, functionality 20, market 15, AI workflow 10, demo 10 |
| OpenClaw Hackathon (id 16) | Mar → Apr 2026 | Same submission pattern; rubric: innovation, technical, scalability/impact, demo |
| AI for Lawyers (id 24) | Nov 2026 | Innovation 30 / **Technical 40** / UX 20 / Impact 10 |

### The HackIndia pattern (expect the same for AgentVerse)
- **Submission:** commit full code to the HackIndia-provided GitHub repo + **2-minute demo video** + architecture & setup instructions + a *functional* prototype.
- **Finals:** shortlisted teams get an email → live demo + architecture walkthrough + Q&A.
- **Previous-edition judging criteria (id 18):** innovation & originality · technical implementation quality · real-world usefulness & scalability · **AI agent capabilities & execution** · product thinking & UX · presentation/demo.
- Sponsor tracks carry the real money and have their own strict requirements — watch for an OpenAI-specific track when PS drop.

---

## 3. Competitor intelligence (from public GitHub repos)

HackIndia team repos are **public**. That means you can study past entries — and everyone can see yours.

### Previous edition (May 2026): 1,000+ team repos, only **~42 with real code**
Repos with substance (READMEs saved locally in `data/may-2026-ai-agents-readmes/`, not published here) cluster into:

| Theme | Examples | Saturation |
|---|---|---|
| Govt-scheme / financial-inclusion bots in Indian languages | YojnaBot, BharatVoice AI, Sahayak AI | 🔴 very high |
| Legal document explainers / legal agents | Nyaya Sahayak, NyayaEval, LexAI | 🔴 high |
| Low-resource language agents (Adaption track) | Asteria (Bhojpuri/Assamese), Vaani-Setu (Konkani), ZyncKrishi | 🔴 high |
| Rural health / agri advisory | SwasthyaAI, TutorPilot, ZyncKrishi | 🟠 high |
| Generic multi-agent orchestrators / website builders | AgentForge, AgentBridge, AutoFounder | 🟠 high |
| Disaster / safety | Raksha AI, SeaSafe, Tamil Worker Safety | 🟡 medium |
| Fraud / finance ops | Invoice fraud detection, Mule-account intel, DETOX pharmacy demand | 🟡 medium |
| **Agents that operate real software** (desktop/browser) | Pecifics LAM (Electron desktop agent) | 🟢 low — only 1 entry |
| **Agent testing / QA / evals** | NyayaEval (legal evals only) | 🟢 very low |

### This edition (AgentVerse): 958 team repos, **2 with code on Day 1**
- **861 of 958** still carry the default `<name>s-team` name, so most entrants are solo or not yet active.
- Early movers: *Citely* ("grounded answers, cited" — a RAG research product) and *FinPilot*.
- **Takeaway:** the bar is "a polished, deployed, actually-agentic product with a clean README and video". Few teams clear it.

---

## 4. The OpenAI angle — use the current stack (as of Oct 2026)

"Supported by OpenAI" means judges and OpenAI reviewers will notice **modern OpenAI primitives**:

| Use | Why |
|---|---|
| **Responses API** | OpenAI's "recommended for all new projects" endpoint; hosted web search, file search, code interpreter, remote MCP |
| **Agents SDK** (Python/TS) | code-first multi-agent, handoffs, guardrails, tracing |
| **Agents API + computer use** (public beta since 10 Sep; computer use added at DevDay 29 Sep 2026) | OpenAI-hosted agent loop + sandbox, subagents, tool search, context compaction |
| **GPT-6.1 Terra** (released 26 Oct 2026) | fast/cheap, strong at **computer use + visual reasoning**, 50% cheaper than GPT-6.1 Sol → stretches the $50 credit |
| GPT-6.1 Sol | harder reasoning / agentic coding, at a fifth of Astra's price |
| MCP (+ proposed **MCP Events**) | event-triggered automations; explicitly listed by the hackathon |
| Realtime / voice | "voice agents" are a suggested build |

⚠️ **Avoid:** **Agent Builder** (shuts down **30 Nov 2026**, the same day as the deadline) and the **Evals** product (read-only from 31 Oct, shuts down 30 Nov). The **Assistants API** is already removed (26 Aug 2026). Build evals in your own code instead.

---

## 5. Recommended problem statements

Selection logic: avoid the saturated themes above; play to the judges (TCS quality engineering, 100x.bot browser agents, C# Corner dev community); use OpenAI's newest capability (computer use + Terra); make it measurable and easy to demo in 2 minutes.

### 🥇 1. "QA-Pilot" — an autonomous QA engineer agent *(recommended)*
**Problem:** Indian startups and IT services teams spend huge effort on manual regression testing, and test suites rot as UIs change.
**Agent:** give it a web-app URL + a user story ("a user can sign up and buy a plan"). A planner agent writes test scenarios. A computer-use agent (Agents API + GPT-6.1 Terra) explores the real app and records steps and screenshots. It exports runnable **Playwright** tests, then files bugs as GitHub issues (via MCP) with repro steps, screenshots and a severity.
**Why it wins:** it's on-thesis for 2 judges (TCS QA, 100x.bot). It shows off OpenAI's newest feature, has nearly zero competition, and gives measurable output (bugs found, tests generated, pass/fail). The demo is visual: an agent clicks through an app live. Ship it with a seeded buggy demo app so the video always lands.

### 🥈 2. "Bahi-Khata Agent" — invoice-to-books agent for Indian SMBs & CA firms
**Problem:** small businesses get invoices as WhatsApp photos and PDFs, and staff retype them into Tally or Zoho Books, then reconcile against GSTR-2B by hand.
**Agent:** ingests invoices from email or WhatsApp. Terra's vision extracts the fields, and the agent validates the GSTIN format. It enters the data into the accounting software via computer use (or API), reconciles against the 2B export, and flags mismatches and duplicate or suspicious invoices for human approval.
**Why:** this is literally OpenAI's own headline use case for Terra ("reading incoming invoices and entering their details into accounting software"), localised to India. It has a clear ROI story for the growth judge, and only a fraud-detection cousin exists in past entries.

### 🥉 3. "Form Saathi" — a voice agent that *completes* government/college forms
**Problem:** past entries only *tell* people which scheme they qualify for. Nobody fills the form.
**Agent:** a Hindi/Hinglish voice conversation (Realtime) collects the details. A computer-use agent fills the portal form, and a mandatory human-approval step comes before submit. Use a mock portal for the demo, since real portals have CAPTCHAs, which the agent must not bypass.
**Why:** it turns the most saturated theme into the "agent that acts" version. The risk is that it looks similar to the crowded scheme bots, so the pitch must stress *execution*.

### Must-haves for whichever you pick (straight from HackIndia's rubric)
1. A **deployed live link**, plus a README with an architecture diagram, setup steps and the OpenAI APIs used.
2. A **2-minute demo video** linked in the README.
3. Visible **agent capability**: multi-step tool use, guardrails, a human-in-the-loop step, and a tracing screenshot.
4. A small **eval table** (e.g. 20 test tasks → success %, cost per task, latency). Almost no competitor does this.
5. A scalability and real-world-impact slide for the finale Q&A.

---

## 6. Open items / to watch
- **Official tracks and problem statements are still unreleased.** Re-check `https://hackindia.org/api/hackathons/47` (fields `track_prizes`, `judging_criteria`, `rules`) and the WhatsApp group. If an OpenAI-specific track appears, align with it.
- Confirm the real cash vs credit split. The page lists both "$13,000 credit" and "₹5,000+".
- Your repo is public inside `HackIndiaXYZ`, so competitors can read your code and this report.

## Sources
- [AgentVerse '26 event page](https://hackindia.org/2026/agentverse-26-supported-by-openai) · [HackIndia API](https://hackindia.org/api/hackathons/47)
- [Previous edition: AI Agents Hackathon 2026](https://hackindia.org/2026/ai-agents-hackathon-2026)
- [Internshala listing](https://internshala.com/competitions/?p=12814)
- [OpenAI DevDay 2026 recap](https://openai.com/index/devday-2026-recap/) · [Introducing GPT-6.1 Terra](https://openai.com/index/introducing-gpt-6-1-terra/)
- [Apidog: Agents API vs Responses API vs Agents SDK (2 Oct 2026)](https://apidog.com/blog/openai-agents-api-vs-responses-api-vs-agents-sdk/)
- GitHub org [HackIndiaXYZ](https://github.com/HackIndiaXYZ)

---

## 7. Update, 22 Nov 2026: problem statements are out

The event page's embedded data (`problems[]`) now lists four problem statements, each worth $50 of OpenAI credits.
Full text: [`data/agentverse-26-problem-statements.json`](data/agentverse-26-problem-statements.json).

| Code | Track | Title |
|---|---|---|
| PS-01 | Workflow Automation | The Certificate Agent: animated, verifiable, shareable certificates |
| PS-02 | Open Innovation | Build Beyond Boundaries: an original agent for a real problem |
| PS-03 | Voice AI & Conversational Agents | Beyond Chat: a real-time voice agent that acts through tools |
| PS-04 | RAG & MCP | The Codebase Whisperer: repo-aware agent with citations and MCP actions behind human approval |

The PS-02 "what good looks like" text is the only published rubric so far: working prototype, intuitive UX, technical
depth, scalability, reliability, measurable value, live demo, clear documentation and an impact statement, and
explicitly "rather than simply wrapping an existing AI model in a basic interface". Kavach is built for PS-02 and
borrows the voice (PS-03) and "MCP with human approval" (PS-04) requirements as features.

The same data moved `end_date` to 2026-12-04T18:30Z (5 Dec 00:00 IST) and `registration_end_date` to 5 Nov 2026.
`judging_criteria`, `track_prizes`, `rules` and `schedule` are still empty.
