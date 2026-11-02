# Submission checklist — HackIndia AgentVerse '26

HackIndia's usual submission: code in the HackIndia team repo, a ~2-minute demo video, architecture and setup
instructions, and a working prototype. Shortlisted teams then do a live demo with Q&A.

| Deliverable | Status | Where |
|---|---|---|
| Working prototype: gateway + all layers | ✅ built, 34 tests pass | `kavach/` |
| Demo world + 51 scenarios | ✅ | `demo/` |
| Evaluation with numbers | ✅ 100% → 0% attack success, 0 false positives | `evals/results/` |
| Dashboard (Attack Lab, approvals, flight recorder, evals, policy, vault, integrate) | ✅ built | `frontend/` |
| Agents SDK / Responses API / MCP integrations | ✅ (MCP tested end to end; live agent on Azure OpenAI `gpt-6.1-sol`, judge on `gpt-5.6-sol`) | `kavach/integrations/` |
| README with architecture, setup, OpenAI APIs used | ✅ | `README.md` |
| Architecture + API + threat model docs | ✅ | `docs/` |
| Demo video script | ✅ shot list for whoever records | `docs/DEMO_SCRIPT.md` |
| Dockerfile + Render blueprint | ✅ image builds; public demo mode | `Dockerfile`, `../render.yaml` |
| Live deployed link | ⏸ needs your Render login (New → Blueprint → this repo) | see `OPEN_QUESTIONS.md` |
| Approvals on your phone (Telegram) | ✅ built and tested against a fake Bot API; ⏸ needs your bot token | `kavach/integrations/telegram.py` |
| Licence | ✅ MIT | `LICENSE` |
| Demo video (2 min) | 👥 made by teammates | — |
| Pitch deck | 👥 made by teammates | — |
| Code in the HackIndia team repo | ⏸ needs the repo URL | — |
| Live model numbers (`--agent openai`) | ✅ run on Azure OpenAI `gpt-6.1-sol` | `evals/results/REPORT-openai.md` |
| Model judge numbers (`--judge`) | ✅ no change in false positives or friction | `evals/results/REPORT-scripted-judge.md` |
