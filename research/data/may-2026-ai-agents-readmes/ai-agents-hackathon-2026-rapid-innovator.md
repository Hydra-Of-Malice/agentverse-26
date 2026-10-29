# LearnIQ AI: Rapid Innovator
**Hackathon Team Repository: [hackindia-team:ai-agents-hackathon-2026:rapid-innovator]**

LearnIQ AI is powered by the official **Google Agent Development Kit (ADK)**. It uses a robust multi-agent architecture where a central orchestrator delegates tasks to specialized subject experts.

## 🛠️ Google ADK Tools
This system is built using the latest ADK patterns:
- **`adk run`**: Interactive CLI for testing agents.
- **`adk web`**: Built-in beautiful Web UI for the agent team.
- **`adk api_server`**: Production-ready FastAPI integration.
- **Smart Study Planner**: Generates optimized schedules based on syllabus and time.
- **Notes & Revision Generator**: Automatic flashcards, summaries, and formula sheets.
- **Productivity Analytics**: Detailed insights synced to Looker Studio for progress tracking.

## 🏗️ Architecture
- **Backend**: FastAPI (Python) + Google ADK logic.
- **AI Models**: Gemini 1.5 Pro (Reasoning) & Gemini 1.5 Flash (Speed).
- **Database**: Google Cloud Firestore (State & Chat) + BigQuery (Analytics).
- **Frontend**: React + Vite + Framer Motion (Premium UI).
- **Analytics**: Looker Studio Dashboards.

## 🛠️ Setup Instructions

### Backend
1. `cd backend`
2. `pip install -r requirements.txt`
3. Create a `.env` file with `GOOGLE_API_KEY`.
4. `python app/main.py`

### Frontend
1. `cd frontend`
2. `npm install`
3. `npm run dev`

### Analytics
- Import `analytics/bigquery_schema.sql` into Google BigQuery.
- Connect BigQuery to Looker Studio using the provided integration guide.

## 📈 Dashboard Example
- **Student Progress**: Real-time readiness scores.
- **Subject Mastery**: Heatmap of weak vs. strong topics.
- **Time Analytics**: Daily study trends.

## 🛡️ Production Ready
- **Authentication**: Ready for Firebase Auth.
- **Scalability**: Stateless FastAPI design ready for Cloud Run.
- **Modularity**: ADK-based agent architecture allows adding new subject experts easily.
