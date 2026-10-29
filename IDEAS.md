# OpenAI-agent build ideas

Tracks are not yet published; these map to the suggested types (research, voice, workflow automation, RAG, MCP). Stack suggestion (verify current docs before building): OpenAI Agents SDK (Python or TS), Responses API with tools (web search, file search), Realtime API for voice, MCP servers for integrations. Check model names/pricing in OpenAI docs at build time.

1. **ResearchPilot (research agent)** - Multi-agent literature/market researcher: planner agent, web-search agents, a critic agent that checks citations, writer agent producing a cited brief. Demo: ask a question, get a sourced 1-page report with confidence flags. Differentiator: citation verification step.

2. **Bol-Bharat Helpdesk (voice agent)** - Hindi/English voice assistant for a local service (e.g. government scheme eligibility or clinic booking) using the Realtime API, with tool calls to check eligibility and book slots, and handoff to a human transcript. Demo: live phone-style conversation.

3. **OpsFlow (workflow automation)** - Agent that turns an email/Slack-style request into executed steps (create ticket, update sheet, draft reply) with human approval gates and guardrails; full trace view. Demo: inbox of 5 messy requests processed with approvals.

4. **CampusRAG (RAG)** - Ask-your-documents assistant for college/company PDFs (syllabus, policies) using file search / vector store, with page-level citations, "I don't know" abstention, and a small eval set showing accuracy. Demo: side-by-side with plain chat answer.

5. **MCP Toolsmith (MCP integration)** - An MCP server exposing a real dataset/API (e.g. GitHub issues, local expenses, or Indian public data) plus an agent that discovers and composes its tools to answer multi-step questions. Demo: one prompt triggers 3+ chained MCP tool calls, visible in a trace panel.

Selection tip: pick the idea with the most reliable 3-minute demo and a clear eval; add the official track once announced.
