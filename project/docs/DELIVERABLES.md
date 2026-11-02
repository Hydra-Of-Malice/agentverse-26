# Submission checklist — HackIndia AgentVerse '26

HackIndia's usual submission: code in the HackIndia team repo, a ~2-minute demo video, architecture and setup
instructions, and a working prototype. Shortlisted teams then do a live demo with Q&A.

| Deliverable | Status | Where |
|---|---|---|
| Working prototype: gateway + all layers | ✅ built, 32 tests pass | `kavach/` |
| Demo world + 51 scenarios | ✅ | `demo/` |
| Evaluation with numbers | ✅ 100% → 0% attack success, 0 false positives | `evals/results/` |
| Dashboard (Attack Lab, approvals, flight recorder, evals, policy, vault, integrate) | ✅ built | `frontend/` |
| Agents SDK / Responses API / MCP integrations | ✅ (MCP tested end to end; live agent on Azure OpenAI `gpt-6.1-sol`, judge on `gpt-5.6-sol`) | `kavach/integrations/` |
| README with architecture, setup, OpenAI APIs used | ✅ | `README.md` |
| Architecture + API + threat model docs | ✅ | `docs/` |
| Demo video script | ✅ (recording is yours) | `docs/DEMO_SCRIPT.md` |
| Dockerfile | ✅ (not yet deployed) | `Dockerfile` |
| Live deployed link | ⏸ needs a hosting choice | see `OPEN_QUESTIONS.md` |
| Demo video (2 min) | ⏸ needs recording | — |
| Pitch deck | ⏸ waiting for your brief | — |
| Code in the HackIndia team repo | ⏸ repo not found for this GitHub account | — |
| Live model numbers (`--agent openai`) | ✅ run on Azure OpenAI `gpt-6.1-sol` | `evals/results/REPORT-openai.md` |
| Model judge numbers (`--judge`) | ✅ no change in false positives or friction | `evals/results/REPORT-scripted-judge.md` |
