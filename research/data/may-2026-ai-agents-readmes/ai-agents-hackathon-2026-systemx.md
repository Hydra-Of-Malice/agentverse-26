# 🏭 Tamil Worker Safety AI Agent
### HackIndia AI Agents Hackathon 2026 | Team SystemX

## 🚨 Problem
Over 48,000 factory accidents happen in India every year.
Factory workers in Tamil Nadu cannot quickly report hazards 
in their native language. Language barriers delay emergency 
response and cost lives.

## ✅ Solution
A multi-agent AI system where workers report hazards in Tamil.
The agent understands, responds in Tamil with immediate action 
steps, and logs every interaction to a self-improving safety dataset.

## 🎬 Demo Video
[Add YouTube link here after recording]

## 🤖 How It Works
1. Worker types hazard report in Tamil
2. Orchestrator agent analyzes hazard type and severity
3. System responds in Tamil with immediate action steps
4. Every interaction logged to self-improving dataset
5. Worker can correct wrong responses — dataset improves automatically

## 🛠️ Tech Stack
| Layer | Technology |
|-------|-----------|
| LLM | Groq (Llama 3.3 70B) |
| Frontend | React + Vite |
| Backend | Python HTTP Server |
| Dataset | Adaptive Data by Adaption |
| Language | Tamil (ISO 639-1: ta) |

## 📊 Adaption Integration
Every hazard report is logged to a self-improving Tamil safety 
dataset powered by **Adaptive Data by Adaption (adaptionlabs.ai)**.

The system uses a Learn Agent where worker corrections automatically 
improve the dataset — exactly the self-improving AI data pipeline 
Adaption is built for.

- 🤗 HuggingFace: https://huggingface.co/datasets/siveshraajjd07/tamil-factory-safety-dataset
- 📊 Kaggle: https://www.kaggle.com/datasets/siveshraajd/tamil-factory-safety-dataset

## 🚀 Setup Instructions

### Backend
```bash
cd backend
pip install flask flask-cors groq python-dotenv adaption
python app.py
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Environment Variables
Create `.env` file in backend folder:

## ✨ Features
- 🗣️ Tamil language hazard detection
- ⚠️ Real-time severity assessment (Low/Medium/Critical)
- 🧠 Self-improving dataset through worker corrections
- 📱 Mobile-friendly UI
- 🌐 Bilingual Tamil/English responses
- 📊 Live dataset interaction counter


## 🎯 Real World Impact
- 48,000+ factory accidents in India annually
- Millions of Tamil workers with no native language safety tools
- First Tamil factory safety AI agent
- Dataset grows with every worker interaction

## 📦 Dataset
30+ Tamil factory safety interactions open-sourced.
Generated using **Adaptive Data by Adaption** (adaptionlabs.ai)

Covers hazard types:
- Fire (நெருப்பு)
- Chemical (இரசாயனம்)
- Electrical (மின்சாரம்)
- Mechanical (இயந்திரம்)
- Fall (விழுதல்)
- Slip (வழுக்கல்)

## 👤 Team
**Sivesh Raaj D** | Team SystemX  
Participant ID: HI012748  
HackIndia AI Agents Hackathon 2026

## 🙏 Credits
Dataset powered by [Adaptive Data by Adaption](https://adaptionlabs.ai)