# Proxa Echo — AI Avatar Platform × Adaption Adaptive Data

**Proxa Echo** is a real-time conversational AI avatar platform featuring Live2D animated characters, 15-emotion detection, SSE/WebSocket streaming, and multi-LLM support (Ollama, Claude, OpenAI). Originally built for pharma/healthcare HCP roleplay training.

Submitted to **AI Agents Hackathon 2026** (HackIndia) — Adaption Track + Sharp Economy Track.

---

## Adaption Integration — All 4 Requirements ✅

| Requirement | Implementation |
|---|---|
| **Create / Improve Datasets** | Every conversation logged to `adaption-dataset.csv`. `adaption-pipeline.py` uploads via Adaption SDK. |
| **Evaluate AI Responses** | `datasets.get_evaluation()` returns real Adaption quality scores (score_before / score_after). Exposed at `GET /api/adaption/stats`. |
| **Adapt Data for AI Agent** | `datasets.run()` + `datasets.download()` applies Adaption recipes. Adapted tips injected into LLM system prompt via `getAdaptedSystemPromptSupplement()`. |
| **Support Regional Languages** | Detects hi / ta / bn / hinglish / en. Tagged in every CSV row for Adaption's 242-language expansion. |

### Integration Architecture

```
User Message
     │
     ▼
Backend (Node.js / Express)
  ├─ LLM (Ollama / Claude / OpenAI)  ──→  SSE stream to frontend
  ├─ Emotion detection (15 emotions)
  ├─ adaptionService.logConversationTurn()  ──→  adaption-dataset.csv
  └─ getAdaptedSystemPromptSupplement()  ◄──  adaption-guidance.json
                                                      ▲
Frontend                                              │
  └─ FeedbackButtons (👍/👎 + correction)            │
       └─ POST /api/adaption/feedback ───────────────┘
                                         adaption-pipeline.py
                                         (run manually)
                                              │
                                    Adaption Python SDK
                                    ├─ datasets.upload_file()
                                    ├─ datasets.run()  (adaptation recipes)
                                    ├─ datasets.get_evaluation()  (real scores)
                                    └─ datasets.download()  →  Hugging Face / Kaggle
```

---

## Quick Start

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env   # keys already set for demo
npm start
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

### 3. Generate Sample Data (if no live conversations yet)
```bash
node generate-sample-dataset.js
# Creates backend/adaption-dataset.csv with 50 realistic rows
```

### 4. Run Adaption Pipeline
```bash
pip install adaption
python3 adaption-pipeline.py
# Uploads → adapts → evaluates → downloads → writes guidance JSON
```

### 5. Export for Hugging Face / Kaggle
```bash
# GET http://localhost:3001/api/adaption/export
# Downloads proxa-echo-dataset.json
# Upload to Hugging Face + Kaggle with Adaption credited in description
```

---

## Adaption Endpoints

| Endpoint | Description |
|---|---|
| `POST /api/adaption/feedback` | User thumbs up/down + optional correction |
| `GET /api/adaption/stats` | Rows logged, real evaluation scores, guidance status |
| `GET /api/adaption/export` | Full dataset as JSON for HF/Kaggle upload |

---

## Tech Stack

- **Frontend**: React + Vite + Tailwind, Live2D WebGL (CubismSDK)
- **Backend**: Node.js + Express, SSE + WebSocket streaming
- **LLM**: Anthropic Claude / Ollama / OpenAI (configurable)
- **TTS**: Groq Orpheus (~100ms) / Google Neural2
- **Dataset Platform**: [Adaption Adaptive Data](https://adaptionlabs.ai)
- **Emotion detection**: 15-state system parsed from LLM output tags

---

## Hackathon Submission Links

- **Adaption form**: https://uc9yb.share.hsforms.com/2VyQDViA5RQOCS3ydhGF6mA
- **Dataset**: _(add Hugging Face + Kaggle links after uploading)_
- **GitHub**: _(your repo URL)_

---

## Credits

- Dataset built and processed with **[Adaption Adaptive Data](https://adaptionlabs.ai)**
- Live2D avatars: Cubism SDK for Web
- Hackathon: HackIndia AI Agents Hackathon 2026
