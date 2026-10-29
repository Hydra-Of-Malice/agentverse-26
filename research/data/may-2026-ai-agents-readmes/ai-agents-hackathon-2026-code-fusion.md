# FleetGuard AI Platform

> Submitted to **AI Agents Hackathon 2026** by [HackIndia](https://hackindia.org/2026/ai-agents-hackathon-2026)
> **Sponsor Track: Adaption — Adaptive Data Track**

FleetGuard is an AI-powered fleet risk intelligence platform that detects fuel theft, route deviations, unauthorized stoppages, and driver risk patterns using a fine-tuned language model trained on real fleet operations data.

---

## Problem Statement

Fleet operators across logistics and transportation lose significant revenue to fuel theft, unauthorized route changes, and unmonitored stoppages. Existing systems generate raw alerts but lack the ability to explain incidents in natural language or recommend actionable responses. Fleet managers need an intelligent system that can analyze incidents, classify risk, and generate human-readable assessments automatically.

---

## Solution

FleetGuard fine-tunes **Google FLAN-T5** on a curated fleet operations incident dataset adapted using the **Adaption Adaptive Data Platform**. The resulting model — **FleetGuard-v2** — powers a FastAPI backend that accepts incident descriptions and returns structured risk assessments with recommended actions. A single-file HTML dashboard provides a complete fleet monitoring interface including live maps, driver profiling, fuel anomaly detection, and an AI analyst workspace.

---

## Features

- **Fuel Theft Detection** — AI anomaly detection on fuel consumption patterns
- **Route Deviation Monitoring** — Geofence tracking with live Leaflet/OpenStreetMap visualization
- **Unauthorized Stoppage Detection** — Real-time stop feed with per-stop AI explanation
- **Driver Risk Profiling** — Behavioural analysis and risk scoring per driver
- **FleetGuard AI Analyst** — Natural language incident analysis powered by FleetGuard-v2
- **Dataset Intelligence** — Full visibility into the training dataset with scenario distribution
- **Model Transparency** — Validation loss curve, training summary, and model architecture details
- **CSV Export** — Export dashboard metrics, fuel alerts, route corridors, and driver profiles

---

## Tech Stack

| Layer | Technology |
|---|---|
| AI Model | Google FLAN-T5 (fine-tuned) |
| Training Framework | HuggingFace Transformers |
| Training Hardware | Tesla T4 GPU |
| Backend | FastAPI, Python |
| Frontend | HTML, CSS, JavaScript |
| Charts | Chart.js |
| Maps | Leaflet.js + OpenStreetMap |
| Dataset Platform | Adaption Adaptive Data Platform |

---

## Dataset

The model was trained on the **Fleet Operations Risk Analysis Dataset** — created from real fleet trip settlement records and enhanced using the Adaption Adaptive Data Platform.

| Property | Value |
|---|---|
| Records | 3,809 |
| Incident Categories | 26 |
| Risk Levels | Low, Medium, High |
| Format | JSONL |
| Fields | 9 structured fields per record |

**Download:**
- Kaggle: https://kaggle.com/datasets/piyushsrivastava0708/adaption-fleet-ops-risk-analysis
- HuggingFace: https://huggingface.co/datasets/piyushsrivastava0708/adaption-fleet-ops-risk-analysis

---

## Model

| Property | Value |
|---|---|
| Base Model | Google FLAN-T5 |
| Fine-Tuned Model | FleetGuard-v2 |
| Training Dataset | 3,809 fleet incidents |
| Epochs | 5 |
| Hardware | Tesla T4 GPU |
| Validation Loss | 2.108 (↓ 6.7% from epoch 1) |
| Status | Ready for Inference |

**Download model weights:**
https://huggingface.co/piyushsrivastava0708/fleetguard-v2

> `model.safetensors` (~294 MB) is excluded from this repository. Download it from the link above and place it inside `fleetguard_model_v2/` before running the backend.

---

## Project Structure

```
FleetGuard_HackIndia/
├── README.md
├── .gitignore
├── backend/                        # FastAPI inference API
│   ├── app.py                      # Main FastAPI application
│   ├── inference.py                # Model inference logic
│   ├── model_loader.py             # Model and tokenizer loading
│   ├── schemas.py                  # Request/response schemas
│   ├── routes/
│   │   └── analyze.py              # /analyze endpoint
│   ├── requirements.txt
│   ├── README.md
│   └── API_DOCUMENTATION.md
├── frontend/
│   ├── fleetguard_final.html       # Complete single-file dashboard
│   └── logo.jpg
├── training/
│   └── FleetGuard_Training_v2.ipynb  # Model fine-tuning notebook (Google Colab)
├── Adaption/
│   └── Final_Datasets/
│       ├── fleetguard_v4_1_adapted.csv   # Final training dataset
│       ├── fleet_ops_risk_analysis.csv   # Adaption platform output
│       ├── dataset_inventory.txt
│       └── project_statistics.txt
└── fleetguard_model_v2/            # Model config + tokenizer
    ├── config.json
    ├── generation_config.json
    ├── tokenizer.json
    ├── tokenizer_config.json
    ├── spiece.model
    ├── special_tokens_map.json
    └── model.safetensors           # Download from HuggingFace (excluded from git)
```

---

## Installation & Running

### 1. Clone the repository
```bash
git clone https://github.com/HackIndiaXYZ/ai-agents-hackathon-2026-code-fusion.git
cd ai-agents-hackathon-2026-code-fusion
```

### 2. Download model weights
Download `model.safetensors` from HuggingFace and place it in `fleetguard_model_v2/`:
```
https://huggingface.co/piyushsrivastava0708/fleetguard-v2
```

### 3. Create and activate virtual environment
```cmd
D:\Python313\python.exe -m venv venv
venv\Scripts\activate.bat
```

### 4. Install backend dependencies
```cmd
cd backend
pip install -r requirements.txt
```

### 5. Start the backend
```cmd
uvicorn app:app --reload
```
API will be available at `http://127.0.0.1:8000`

### 6. Open the frontend
Open `frontend/fleetguard_final.html` directly in any browser. No server required.

---

## Training Notebook

The model fine-tuning process is documented in [`training/FleetGuard_Training_v2.ipynb`](training/FleetGuard_Training_v2.ipynb).

Covers:
- Dataset loading from `fleetguard_v4_1_adapted.csv`
- Tokenization and prompt formatting
- FLAN-T5 fine-tuning loop (5 epochs, Tesla T4 GPU)
- Validation loss tracking
- Model export to `fleetguard_model_v2/`

---

## API

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | Health check |
| `/health` | GET | API and model status |
| `/analyze` | POST | Analyze a fleet incident |
| `/stats` | GET | Request count |

Full API documentation: [`backend/API_DOCUMENTATION.md`](backend/API_DOCUMENTATION.md)

---

## Team — Code Fusion

| Name | Role |
|---|---|
| Piyush Srivastava | AI/ML, Dataset, Backend |
| Vishal Raj | Backend, Integration |
| Vishesh Satapathy | Frontend, UI/UX |
| Md. Aiman Shafi | Frontend, UI/UX |

---

## Hackathon

**AI Agents Hackathon 2026** — HackIndia
**Sponsor Track:** Adaption — Adaptive Data Track
https://hackindia.org/2026/ai-agents-hackathon-2026
