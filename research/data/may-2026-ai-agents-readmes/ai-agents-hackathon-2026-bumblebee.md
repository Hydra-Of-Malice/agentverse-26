# Vaani-Setu

A self-improving farm-advisory AI agent for **Konkani** — a low-resource Indian language with ~2.5M speakers and almost no coverage in major LLM training corpora. Built for the **Adaptive Data Track** of the AI Agents Hackathon 2026.

> **The project IS a living, improving dataset.** The agent is its visible face. Watch the dataset's quality score climb in real time as native speakers correct → Adaptive Data adapts → the retrieval corpus rebuilds.

| | |
|---|---|
| Language | Konkani (ISO 639-3 `kok`, Devanagari) |
| Advisor | Google Gemini 2.5 Flash |
| Judge | Anthropic Claude Haiku 4.5 (different family — no grade inflation) |
| Embeddings | Gemini `gemini-embedding-001` via Chroma |
| Data platform | **[Adaptive Data](https://adaptionlabs.ai)** |
| Dataset | Hugging Face · Kaggle (publish after first adapt run) |

## Team — bumblebee
- Mahi Bagrecha
- Atharv Dhole
- Raj Choudhari

`hackindia-team:ai-agents-hackathon-2026:bumblebee`

---

## How the four Adaptive Data verbs map to this build

The non-negotiable for the prize is using all four verbs visibly in code. They live in [`backend/app/adaptive/lifecycle.py`](backend/app/adaptive/lifecycle.py) as named top-level functions, and are orchestrated end-to-end by [`backend/app/flywheel.py`](backend/app/flywheel.py):

| Verb | Where it runs | What it does |
|---|---|---|
| **ingest** | `lifecycle.ingest_file()` → `client.datasets.upload_file(...)` | Pushes the current corpus + new corrections to Adaption as a fresh dataset. |
| **adapt** | `lifecycle.adapt()` → `client.datasets.run(...)` (with `estimate=True` first, gated on per-run + cumulative credit budgets) | Runs grounding + reasoning-traces recipes on the dataset. Returns an `estimated_credits_consumed` we record in the ledger. |
| **evaluate** | `lifecycle.evaluate()` → `client.datasets.get_evaluation(...)` | Returns `score_before → score_after → improvement_percent`. This is the hero metric — the AdaptRun view animates it live. |
| **export** | `lifecycle.export_to_path()` → `client.datasets.download(...)` | Pulls the adapted JSONL (now with `enhanced_prompt` + `enhanced_completion` columns from the reasoning-traces recipe) and writes it locally as the next dataset version. |

A fifth verb — `client.datasets.publish(target='huggingface' | 'kaggle')` — is the native publish path; we use it for the open-sourced dataset (Phase 7).

## Architecture

```
                  ┌──────────────────── FRONTEND (React + Vite) ────────────────────┐
                  │  Advisory · Hunter · Corrections · Adapt Run · Dataset          │
                  │  + persistent score header + /ws/metrics live dot               │
                  └──────────────────────── REST + WebSocket ────────────────────────┘
                                                  │
                  ┌─────────────────── BACKEND (FastAPI + LangGraph) ────────────────────┐
   ┌──────────┐   │ ┌──────────────────┐  ┌────────────────────┐  ┌──────────────────┐ │
   │ Gemini   │◄──┼─┤ Vaani-Setu       │◄─┤ Chroma corpus      │  │ Long-Tail Hunter │ │
   │ advisor  │   │ │ Advisor (RAG)    │  │ (Gemini embeds)    │  │ (Claude judge)   │ │
   └──────────┘   │ └────────┬─────────┘  └──────────▲─────────┘  └────────┬─────────┘ │
                  │          │                       │ rebuild              │ candidates│
                  │ ┌────────┴─────────┐  ┌──────────┴────────────────────┐ │           │
                  │ │ Corrections q    │  │ Flywheel orchestrator         │◄┘           │
                  │ └────────┬─────────┘  │ (ingest→adapt→eval→export)    │             │
                  │          └────────────┤    + WebSocket stage stream   │             │
                  │                       └────────────┬──────────────────┘             │
                  │ ┌─────────────────┐                │                                 │
                  │ │ SQLite          │                │                                 │
                  │ └─────────────────┘                ▼                                 │
                  └─────────────────────────── Adaptive Data API ──────────────────────┘
                                                  │
                                                  ▼
                                  Hugging Face  +  Kaggle  (public)
```

## Quick start

Full step-by-step in [`SETUP.md`](SETUP.md). Short version:

```powershell
# 1. Fill in 3 keys (ADAPTION_API_KEY, GOOGLE_API_KEY, ANTHROPIC_API_KEY) in .env
Copy-Item .env.example .env
notepad .env

# 2. From backend/, generate seed → build corpus → smoke-test Adaption
cd backend
python -m scripts.generate_seed     # ~100 Konkani Q&A via Gemini (free)
python -m scripts.rebuild_corpus    # Chroma + Gemini embeddings (free)
python -m scripts.smoke_adaptive    # validates ingest/adapt/evaluate/export (~3 credits)

# 3. Start the backend
python -m uvicorn app.main:app --reload --port 8000

# 4. In a second terminal, start the frontend
cd frontend
npm run dev
# open http://127.0.0.1:5173
```

## The data flywheel

1. **Seed** — Gemini drafts ~100 Konkani Q&A pairs across five topics (sowing / pest / irrigation / scheme / mandi). Labeled `source=synthetic`. *(One command.)*
2. **Long-Tail Hunter** — 30 pinned probe questions run through the advisor; Claude Haiku scores every answer 0–10. Failure clusters are surfaced by topic. *(Hunter view.)*
3. **Corrections** — Native speakers correct the worst answers via the Advisory chat. Tagged `source=human_corrected`. *(Advisory + Corrections views.)*
4. **Adapt** — `/flywheel/adapt` ingests the merged corpus + corrections into Adaption, runs `reasoning_traces` + `deduplication` + `hallucination_mitigation`, and exports the enriched JSONL as the next dataset version. *(Adapt Run view.)*
5. **Evaluate** — Adaption's evaluation returns `score_before → score_after`. The hero score sweeps live via WebSocket. The smoke test on a 10-row English subset achieved **+100% improvement** (4.0 → 8.0).
6. **Rebuild** — The new corpus replaces Chroma. The advisor is now visibly better at the previously-weak topics.

## Repo layout

```
vaani-setu/
├── MASTER_PROMPT.md       # source-of-truth build spec (Phase 0 decisions locked)
├── SETUP.md               # step-by-step setup guide
├── README.md              # this file
├── .env.example
├── docs/
│   ├── dataset_card.md    # HF + Kaggle dataset card
│   └── DEMO_SCRIPT.md     # 2-minute demo runbook
├── backend/
│   ├── requirements.txt
│   ├── scripts/
│   │   ├── generate_seed.py        # bootstrap: Gemini drafts 100 Konkani Q&A
│   │   ├── rebuild_corpus.py       # load latest DatasetVersion into Chroma
│   │   ├── smoke_adaptive.py       # one-shot Adaption ingest→adapt→evaluate→export
│   │   └── publish_dataset.py      # publish latest adapted dataset to HF + Kaggle
│   ├── data/
│   │   ├── probes/v1.jsonl         # 30 pinned eval questions (tracked)
│   │   └── (gitignored runtime: vaani.db, chroma/, datasets/, credits.json)
│   └── app/
│       ├── main.py                 # FastAPI app: /health, /advisor, /hunter,
│       │                           # /corrections, /flywheel, /metrics, /runs,
│       │                           # /ws/metrics, /publish/*
│       ├── config.py               # pydantic-settings reads .env
│       ├── db.py · models.py       # SQLite via SQLModel
│       ├── flywheel.py             # end-to-end orchestrator
│       ├── ws.py                   # WebSocket broadcaster
│       ├── adaptive/               # client.py · lifecycle.py · ledger.py
│       ├── agent/                  # llm.py · advisor.py · hunter.py · graph.py
│       ├── retrieval/              # store.py (Chroma + Gemini embeddings)
│       ├── data/                   # schema.py · seed.py
│       └── publish/                # huggingface.py · kaggle.py
└── frontend/
    ├── package.json
    ├── vite.config.js              # proxies /api and /ws to :8000
    └── src/
        ├── App.jsx                 # sidebar + persistent score header
        ├── api.js · useSocket.js · useAnimatedNumber.js
        ├── styles.css              # CSS variables + semantic classes
        └── views/                  # Advisory · Hunter · Corrections · AdaptRun · Dataset
```

## Credit safety

- The Adaptive Data ledger at `backend/data/credits.json` is the authoritative count of credits burned.
- Every `adapt()` call runs `estimate=True` first; if the estimate exceeds `MAX_CREDITS_PER_RUN` (default 60) it refuses to proceed.
- Cumulative spend is also gated against `CREDITS_TOTAL_BUDGET` (default 500 — the hackathon grant).
- The smoke test costs ~1–3 credits; a full real adapt of the 100-row Konkani corpus runs ~5–20 credits.

## Eligibility checklist (Adaptive Data Track)

- [x] All four verbs in code (ingest · adapt · evaluate · export)
- [x] Hero metric (`score_before → score_after → improvement_percent`) animated live
- [x] Genuinely low-resource language (Konkani, not Hindi/Tamil/Bengali)
- [x] Adaption credited in README + dataset card
- [x] `estimate=True` + per-run + cumulative credit gates
- [ ] Dataset public on Hugging Face *(after first adapt run + `python -m scripts.publish_dataset --hf ...`)*
- [ ] Dataset public on Kaggle *(same as above with `--kaggle ...`)*
- [ ] Submission form filed before **June 15, 2026 · 5:30 PM IST**

## Credit

This project is **powered by [Adaptive Data](https://adaptionlabs.ai)**. The 500-credit hackathon grant funds the iteration loop that makes the Konkani corpus measurably better every cycle. Without `datasets.run()` and `datasets.get_evaluation()` returning a defensible `improvement_percent`, this would be just another RAG app — Adaptive Data is what makes it a *living dataset*.

---

**License:** MIT (code) · CC-BY-4.0 (dataset)

Team **bumblebee** · AI Agents Hackathon 2026
