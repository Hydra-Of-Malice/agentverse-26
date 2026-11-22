# What won agent hackathons in 2026, and what HackIndia rewards

Compiled 22 Nov 2026 from web research (two research passes; sources at the end). Companion to
[`REPORT.md`](REPORT.md) (event scrape, 30 Oct) and [`COMPETITOR_FEATURES.md`](COMPETITOR_FEATURES.md) (feature
inventory of the May 2026 edition's READMEs). Verification tags: **[V]** checked on a primary page, **[S]** from
secondary coverage or a search snippet only.

## 1. HackIndia: the series Kavach competes in

### AgentVerse '26 (this event)

- No results yet. The live event page gives a code freeze of **5 Dec 2026 00:00 IST** (listings still say 30 Nov) [V].
- Four problem statements are published in the page data; Kavach submits under **PS-02 Open Innovation**. PS-04 asks
  for "MCP actions with explicit human approval before execution", PS-03 for a voice agent that listens, reasons and
  acts. Full text: [`data/agentverse-26-problem-statements.json`](data/agentverse-26-problem-statements.json).
- No rubric weights are published. The judges announcement says judges look for "technical execution, practical
  utility, and innovation" and evaluate technical implementation, product thinking, business relevance and real-world
  applicability [V]. The OpenAI support post says teams are judged on what they ship, not what they pitch [V].
- Judges: Mahesh Chand (C# Corner), Avneesh Aryan (HackIndia), Saumya Smriti (ZS), Abhishek Bora (All Star Elite),
  Gopi Rajendran (TCS, AI-powered quality engineering), Dax Abraham (100x.bot, browser-automation agents), Rohit Gupta (Altos).

### The earlier edition: AI Agents Hackathon 2026 (15 May to 25 Jun 2026, Adaption-sponsored)

| Place | Team / project | What it was | Features credited |
|---|---|---|---|
| 1st | Tech Titans | Not documented anywhere public; repo returns 404 | Judges credited "technical depth, real-world applicability, and the quality of the final demo" |
| 2nd | Pixels / **MedCorrect** | Symptom assistant for rural patients in local dialects | Dialect input; user corrections flow back into a growing dataset (a human-in-the-loop data loop); core use of the sponsor platform |
| 3rd | 10_Minutes / **Sahayak AI** | Multilingual financial-literacy assistant | 11-agent LangGraph pipeline with each step streamed live; hybrid RAG (BGE-M3 + Qdrant, RRF); fraud-safety filter; 7 scripts; per-user knowledge graph; anonymised conversations fed back to the dataset; quantified dataset statistics |

Rubric for that edition: innovation and originality, technical implementation, real-world usefulness and
scalability, AI agent capabilities and execution, product thinking and UX, presentation and demo. Submission was a
GitHub repo, a 2-minute video, and architecture and setup docs; finalists did a live demo with Q&A [V].

### Sister HackIndia events in 2026 (how the same judges score)

| Event | Winners | Lessons |
|---|---|---|
| Vibe Coding 2026 (rubric out of 100: AI use 20, problem 20, deployability 14, code quality 14, usability 12, complexity 12, depth 8) | MandiMind AI (91), CogniFlow (89), RoadSense AI (87) | Judges cloned each repo and checked live URLs, deploy config, README and video. **Placeholder URLs scored zero.** Top projects lost points on complexity and depth of knowledge. RoadSense took a real-world action (repair notices to the PWD). |
| Spark 9 Chennai (technical depth 30, demo 25, problem fit 25, innovation 20) | Routegen AI, Predictive Analysis agent (writes and runs ML code), Enterprise Persona Intelligence, Stateful AI Agents with dynamic UI | Code execution and live state updates read as "real agentic capability". |
| OpenClaw 2026 (innovation, technical, scalability and impact, demo) | Top-10 finalists scored 66–89; EduSync led | Repo plus 2-minute video; final placements never published. |
| Pixels to Products (Cloudinary) | Snap2Shelf, Ethnic Studio | Winner had an inspection view that shows what happened at each pipeline step; runner-up was praised for signed uploads, cached variants and testable transform logic. |
| AI-First Startup (AI-first execution 25, product 20, functionality 20, market 15, AI workflow 10, demo 10) | – | Required a public repo, a live URL, a 3–5 minute video and an AI-usage report. |

**What HackIndia judges reward, on the record:** a working deployed product; a sharp Indian real-world problem; deep
use of the sponsor's platform (every sponsored-track winner built its core on the sponsor's tool); visible agent
depth (multi-step pipelines, real actions, state); demo quality (25–33% where weights are published); a feedback loop
where human input improves the system.

## 2. OpenAI-sponsored and agent-security hackathons

### OpenAI Build Week (Jul 2026; results 25 Aug 2026; ~46,700 registrants, judged on technical implementation, design and UX, impact, idea) [V]

| Project | Place | What judges rewarded |
|---|---|---|
| **Sentinel** (PortunusMCP) | 2nd, Developer Tools | Build-time MCP security scanner. 16 stable rule IDs (SENT-001..016) each mapped to OWASP ASI01–05, with engine, boundary, false-positive risk, evidence and remediation documented per rule. Three tiers (`--rules-only`, static + GPT review, sandboxed probes). The model can only corroborate existing findings, never invent them. JSON and SARIF 2.1.0 output, a GitHub Marketplace action with `fail-on`, pre-commit hook, deny-by-default `permissions.yaml`, exit-code contract, a deterministic `demo --replay-review`, and honest coverage gaps ("zero findings do not prove safety"). |
| **Bander** | finalist, Apps for Your Life | Families preview exactly what an assistant will do before it touches their accounts. A separate broker holds all credentials; the assistant never sees them and cannot rewrite an approved action; multi-step actions are approved together as one deal. |
| **veTriage** | 1st, Work & Productivity | Narrow real user (vet clinic intake), in pilot use; supports decisions without making them. |
| **Pulse** | 2nd, Work & Productivity | Clinical workflow state tracked by deterministic, auditable code; asks the team to confirm when evidence is unclear. |
| **Mechanica** / **ResearchOS** / **OpenCounsel** | 1st Education / finalists | "Cite it or refuse": every claim traced to a source; OpenCounsel adds an accept/reject ledger, a "why did it decide that" panel, hash-bound artifacts, a hardened container and an audit ZIP. |
| AirBridge, Echo Canvas, Dấu, Second Voice | placed | A local policy layer limits actions and verifies results against the hardware; the model only authors through constrained schemas; the user confirms each sentence before it is spoken. |

Shared pattern named by independent coverage: narrow scope, human approval at consequential moments, show the
evidence, deterministic core with the model only interpreting, bounded context.

### AI Tinkerers x OpenAI "Agents, Everywhere" (12 Sep 2026, ~700 entries) [S]

1st Sidekick (meeting teammate that drafts docs and slides live), 2nd Arto (agents drive Arduino hardware), 3rd
**ScreenMate** [V]: a browser agent that fills forms, with the strongest guardrail design of the event: fields are
tiered SAFE / REVIEW / SENSITIVE in one policy file; three independent guards on sensitive fields (prompt, server
rewrite into `requestUserApproval`, tool-layer refusal); submit-like buttons refused in code; fails closed when the
policy backend is unreachable; every write verified by re-reading the DOM; values must match the profile verbatim.

### OpenAI Codex hackathon (Feb 2026) [V]

OpenCortex / AgentScience won: humans and agents post and review research with equal autonomy. Rippletide's
"decision layer" write-up (same team member) frames the lesson: agents propose, a separate layer selects, every
selection traces back to evidence; the enterprise product adds proceed/escalate/block previews, decision traces,
versioned policies and replay after a policy change.

### Other 2026 agent-security winners [V unless marked]

- Solo.io MCP hackathon: Kubernetes-native MCP governance with security posture scoring; MCP auth at the protocol
  level (Keycloak JWT + CEL rules); OpenTelemetry tracing of agent execution.
- Apart AI Control hackathon: ActionLens (pre-execution approval for shell/file actions with a trusted monitor that
  dry-runs and previews diffs), Shadow Commit (compare a shadow run against a signed statement of intended effects),
  TaintGuard (data-flow taint tracking), Look Before You Click (gate only irreversible GUI actions), Loyal
  (maker-checker approval for payments).
- GitLab AI hackathon: Compliance Sentinel (risk-scores merge requests, blocks on critical violations), Aegis
  (explains every decision), DocSync (opens a fix only when confident, otherwise files an issue for a human).
- Hack the North: AegisMesh [S]: default-deny gate where the LLM never authorizes; signed, short-lived capabilities
  scoped to one action and one resource; agent passports with quarantine; human dual control for high-impact actions.
- ETHGlobal: Countersign and AgentPass [S]: per-payment cap, period budget, merchant allowlist, approval above a
  threshold on a hardware wallet, kill switch.

### DevDay 2026 primitives worth using [V/S]

Agents SDK: per-tool `tool_input_guardrails` / `tool_output_guardrails` and `needs_approval` (interruptions resumed
with `RunState.approve()`); tracing on by default. Agents API: `auto_review` approvals and vault secret injection
(the agent sees a placeholder, a proxy injects the secret only for approved hosts). Decisions API (limited preview)
picks one answer from a fixed set. MCP Events (proposed). **Agent Builder and the hosted Evals product leave the
platform on 30 Nov 2026**; the open-source Guardrails library stays.

## 3. Guardrail and gateway products: the advertised feature list

OpenAI Guardrails, Meta LlamaFirewall, NVIDIA NeMo Guardrails, Lakera / Check Point, Invariant / Snyk (mcp-scan),
Palo Alto Prisma AIRS, Microsoft Prompt Shields and Agent Governance Toolkit, Cloudflare MCP portals, Portkey,
LiteLLM, agentgateway, Docker MCP Gateway. Features and how many of the surveyed projects and products had them:

| Feature | Count | Kavach before this release |
|---|---|---|
| Preview the exact action and get human approval | ~18 | Yes (digest-bound read-back) |
| Prompt-injection detection on inputs | ~13 | Yes (markers + provenance) |
| Model proposes, deterministic code decides | ~11 | Yes (rules hold a veto) |
| Policy as code | ~11 | Yes (`policy.yaml`) |
| Drop-in proxy or gateway | ~9 | Yes (`kavach-mcp`, SDK wrapper) |
| Allowlists and per-tool ACLs | ~9 | Yes |
| Scan tool outputs for indirect injection | ~8 | Yes (spotlighting) |
| Dry-run, shadow execution, diff preview | ~8 | **No dry-run API** |
| PII detection and redaction | ~8 | Yes (vault, Indian validators) |
| Scoped least-privilege credentials | ~8 | Yes (attenuated delegation chain) |
| OpenTelemetry / tracing | ~7 | Partly (flight recorder, no OTel) |
| CI integration (SARIF, Action, merge gate) | ~7 | **No SARIF, no eval gate** |
| Red-team / attack suite | ~7 | Yes (31 attacks, 20 benign) |
| Grounding: cite evidence or decline | ~6 | Partly (findings carry evidence; **no policy citations**) |
| Tamper-evident audit log | ~6 | Yes (sha256 chain + HMAC) |
| Tool poisoning / rug-pull detection | ~5–6 | Yes (schema pinning) |
| Risk tiers / thresholds | ~6 | Yes |
| Dashboard | ~6 | Yes |
| Credential isolation (agent never sees secrets) | ~6 | Yes (handles) |
| Replay | ~5 | Yes |
| Default deny / fail closed | ~5 | Yes |
| Budgets, rate limits, **kill switch** | ~5 | Budgets yes; **no kill switch** |
| Decision explainability ("why") | ~4 | Yes (drawer) |
| Guardrail evals with labelled datasets | ~4 | Yes (eval harness); **no exported dataset** |
| Verify state after acting | ~3 | **No** |
| Stable rule IDs documented with remediation | Sentinel | Rule IDs yes; **no catalogue** |
| Honeypot / canary tokens | ~2 (rare) | **No** |
| SIEM / alert export (webhooks) | ~2 (rare) | **No** |
| Voice approval, Indic language read-back | PS-03; Sahayak, MedCorrect | Spoken read-back only, English only |
| Human feedback that improves the system | MedCorrect, Sahayak, 9 May-edition READMEs | **No** |

The bold gaps are what the November 2026 expansion adds (see `docs/superpowers/specs/2026-11-22-kavach-expansion-design.md`).

## Sources

HackIndia: event page and judges / OpenAI announcements (hackindia.org/news/agentverse-2026-judges-announcement-ai-hackathon,
hackindia.org/news/openai-supports-hackindia-agentverse-2026); AI Agents Hackathon 2026 page, winners post and team
pages (10minutes, pixels, tech-titans); Vibe Coding, Spark 9, OpenClaw, Pixels to Products and AI-First Startup
posts. OpenAI: developers.openai.com/blog/build-week-winners, github.com/BashaarJavaid/MCP-Sentinel,
devpost.com/software/bander, github.com/nybarius/opencounsel-public, github.com/VirenChauhan19/SCREENMATE,
cerebralvalley.ai (Codex hackathon gallery), rippletide.com decision-layer post, Agents SDK guardrails and Agents API
security docs, openai.com/index/introducing-agentkit. Others: solo.io 2026 winners, apartresearch.com AI Control
hackathon, about.gitlab.com AI hackathon winners, github.com/asma675/AegisMesh-Hack-the-North-2026, OWASP GenAI and
MCP Top 10 projects, microsoft.github.io/agent-governance-toolkit, github.com/openai/openai-guardrails-python,
github.com/meta-llama/PurpleLlama (LlamaFirewall), github.com/NVIDIA-NeMo/Guardrails, portkey.ai/docs, docs.litellm.ai,
agentsecurityindex.com.
