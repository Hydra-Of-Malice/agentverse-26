# Event notes: HackIndia AgentVerse '26 (Supported by OpenAI)

Last checked: 2026-11-22 (re-fetched the official page; its embedded data now carries four problem statements and a later end date). Earlier check: 2026-10-29.
Official page: https://hackindia.org/2026/agentverse-26-supported-by-openai

## Snapshot
| Item | Detail | Status |
|---|---|---|
| Format | Online / virtual, national AI-agents hackathon | Verified (page) |
| Registration | Opened 22 Sep 2026 00:10 IST; the page data now shows it closing 5 Nov 2026 17:55 IST (extended from 26 Oct) | Verified (page data) |
| Entry fee | INR 100 per member | Verified (page) |
| Registered (page counter) | 1,040 teams / 1,156 builders (capacity listed 10,000) | Verified (page) |
| Hacking window | 30 Oct 2026 00:08 IST -> **5 Dec 2026 00:00 IST** (page data `end_date` moved from 30 Nov to 2026-12-04T18:30Z on the 22 Nov check; the visible page still said "releasing soon" for tracks) | Verified (page data) |
| Results | "After judging", no date given | Verified (no date) |
| Tracks / problem statements | Four problem statements published in the page data (see below) | Verified (page data, 22 Nov) |
| Suggested build types | Research agents, voice agents, workflow automation, RAG systems, MCP integrations | Verified |
| Tech tags | AI, AI Agents & Automation, GenAI | Verified |

## Prizes (as listed; page does not reconcile figures)
- Pool shown as ~$13,000 (OpenAI credits); $12,500 in OpenAI credits; $50 API credits per eligible team.
- 30,000 SHARP tokens for 3 winning teams.
- 3 x Stirae Pro (3 months each); page says winners need compatible Mac (M1 or newer).
- Top teams invited to HackIndia National Finale, Delhi NCR; internship opportunities mentioned.
- A separate "INR 5,000+" pool is also mentioned; unclear how it relates. UNVERIFIED meaning.
- Participation certificate: "subject to applicable participation requirements".

## Judges
Mahesh Chand (C# Corner), Avneesh Aryan (HackIndia), Saumya Smriti, Abhishek Bora (Head of Digital Growth), Gopi Rajendran (TCS), Rohit Gupta (ThinkVerse Pvt Ltd).

## Problem statements (published in the page data, checked 2026-11-22)

Saved verbatim in [`research/data/agentverse-26-problem-statements.json`](../research/data/agentverse-26-problem-statements.json).
Each carries "$50 worth of OpenAI API Credits".

| Code | Track | Title | What a strong entry looks like (summary) |
|---|---|---|---|
| PS-01 | Workflow Automation | The Certificate Agent | Animated, verifiable, shareable hackathon certificates with QR verification pages and bulk generation |
| PS-02 | Open Innovation | Build Beyond Boundaries | An original agent that solves a real problem: working prototype, intuitive UX, technical depth, scalability, reliability, measurable value, live demo, clear docs, impact statement |
| PS-03 | Voice AI & Conversational Agents | Beyond Chat | Real-time voice agent: low latency, intent recognition, contextual memory, interruption handling, tool use, multilingual, live demo of listening, reasoning and acting |
| PS-04 | RAG & MCP | The Codebase Whisperer | Repository-aware agent with file/line citations, onboarding guides, MCP actions **with explicit human approval**, measurable retrieval accuracy |

**Kavach submits under PS-02 (Open Innovation).** It also demonstrates two things the other statements ask for:
PS-03's voice interaction (spoken read-back and voice approval of held actions) and PS-04's "MCP tools with human
approval" (the `kavach-mcp` proxy and digest-bound approvals). The page's event-level `judging_criteria` field is
still empty; the PS-02 "good looks like" text is the closest published rubric.

## Links
- Event page: https://hackindia.org/2026/agentverse-26-supported-by-openai
- Registered teams: https://hackindia.org/2026/agentverse-26-supported-by-openai/teams
- WhatsApp group (only community link found; no Discord on page): https://chat.whatsapp.com/HW9WJu1RKAUI1NNoGPiDIx
- FAQ: https://hackindia.org/faq  | Terms: https://hackindia.org/terms | Code of conduct: https://hackindia.org/code-of-conduct | Contact: https://hackindia.org/contact
- Socials: X @HackIndiaXYZ, LinkedIn hackindiaxyz, Instagram hackindiaxyz, GitHub HackIndiaXYZ
- Contact phone listed: +91 9910125804
- Partners: https://stirae.ai/ , https://sharpeconomy.org/

## What you must verify yourself
1. You (and each teammate) are actually registered and fee paid - registration is closed, no late entry.
2. Whether $50 OpenAI credits are auto-issued or must be claimed (page gives NO claim process) - ask in WhatsApp / via /contact.
3. Submission format, deadline time, judging criteria, team size cap - not published on event page.

## Files here
- TASKS.md - ordered checklist with dates
- RULES_AND_SUBMISSION.md - what is known vs unknown
- IDEAS_V2.md - ideas built on your own repos + what won agent hackathons in 2026 (start here)
- IDEAS.md - first, generic idea list (superseded)
- research/REPORT.md - full scrape: past editions, competitor repos, OpenAI stack, recommended problem statements
- project/ - **Kavach**, the build: library, server, dashboard, evals (start with project/README.md)
- landing/ - the one-page 3D landing site for Kavach that links to the live agent (see landing/README.md)

## Run Kavach locally

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) and Node.js 24 LTS. From this repository,
these commands work in macOS/Linux shells and Windows PowerShell without activating a virtual environment:

```sh
cd project
uv sync --locked --all-extras --python 3.12
npm --prefix frontend ci
npm --prefix frontend run build
uv run --locked python -m server.app
```

Open http://localhost:8765 for the dashboard. A fresh checkout runs the scripted demo without model credentials.
See [the project README](../project/README.md#quick-start) for optional OpenAI/Azure configuration, the separate
landing page, tests and deployment instructions. The browser suite builds both apps into temporary directories
and runs against its own offline API process; it never needs the deployed website.

From `project/`, run the Python checks with `uv run --locked python -m pytest tests -q`. Run browser journeys with
`uv run --locked python -m playwright install chromium`, then `uv run --locked python -m pytest browser_tests -q`
on macOS/Linux. All CI checks and both npm builds are defined in [.github/workflows/quality.yml](../.github/workflows/quality.yml).
