# AI-Powered Bulk Invoice Fraud Detection System

Web application for Indian CA firms and auditors to upload bulk invoices, detect fraud using AI, verify GST/PAN/MCA registrations, compare prices against market rates, generate audit reports, submit to MCA, and store tamper-proof records on blockchain.

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | HTML, Tailwind CSS, JavaScript, Chart.js |
| Backend | Python, FastAPI, Celery |
| AI/ML | Scikit-learn, Pandas, NumPy, Tesseract OCR, OpenCV |
| Databases | PostgreSQL, MongoDB, Redis |
| Blockchain | Ethereum, Solidity, Web3.py |
| Security | JWT, bcrypt, rate limiting |
| Deploy | Docker Compose |

## Quick Start

### 1. Start infrastructure

```bash
docker-compose up -d postgres mongodb redis
```

### 2. Install Python dependencies

```bash
python -m venv venv
# Windows
venv\Scripts\activate
# Linux/Mac
source venv/bin/activate

pip install -r requirements.txt
```

### 3. Configure environment

```bash
copy .env.example .env
```

Edit `.env` with your database URLs and API keys. Use `mock` for GST/MCA keys during development.

### 4. Run backend

```bash
set PYTHONPATH=.
uvicorn backend.main:app --reload --port 8000
```

### 5. Run Celery worker (optional, for async bulk processing)

```bash
celery -A backend.celery_app worker --loglevel=info
```

### 6. Serve frontend

Open `frontend/index.html` via a local server (required for API calls):

```bash
cd frontend
python -m http.server 3000
```

Set API URL in browser console if needed: `window.API_BASE = 'http://localhost:8000'`

Or use Docker: `docker-compose up --build`

- Frontend: http://localhost:3000
- API: http://localhost:8000
- API docs: http://localhost:8000/docs

## Demo Accounts

| Role | Email | Password | Access |
|------|-------|----------|--------|
| Admin | admin@cafirm.in | admin123 | Full access |
| Auditor | auditor@cafirm.in | auditor123 | Upload & verify |
| Finance Manager | finance@cafirm.in | finance123 | Dashboard & reports |

## Sample Data

Generate a test Excel file:

```bash
python sample_data/generate_sample.py
```

Upload `sample_data/sample_invoices.xlsx` from the Upload page.

### Mock GST numbers (valid)

- `27AABCU9603R1ZM` — ABC Technologies (active)
- `29AADCB2230M1Z5` — Beta Solutions (active)

### Mock MCA companies

- `ABC Technologies`
- `Beta Solutions`

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | JWT login |
| POST | `/api/upload` | Bulk invoice upload |
| GET | `/api/upload/status/{task_id}` | Processing status |
| GET | `/api/invoices` | List invoices with scores |
| POST | `/api/verify/gst` | Verify GST |
| POST | `/api/verify/pan` | Verify PAN |
| POST | `/api/verify/mca` | Verify MCA company |
| POST | `/api/verify/price` | Price fraud check |
| POST | `/api/report/generate` | Generate PDF/Excel report |
| POST | `/api/report/send-mca` | Submit to MCA |
| GET | `/api/dashboard/stats` | Dashboard statistics |

## Fraud Scoring

| Score | Status | Color |
|-------|--------|-------|
| 0–30 | CORRECT | Green |
| 31–70 | SUSPICIOUS | Yellow |
| 71–100 | FRAUD | Red |

Factors: GST validity, PAN match, MCA registration, price inflation (>20%), duplicates, quantity mismatch, ML adjustment.

## Blockchain

Deploy `backend/blockchain/contract.sol` to a local Ganache/Hardhat node:

```bash
# Set CONTRACT_ADDRESS and PRIVATE_KEY in .env
```

Without configuration, the system uses an in-memory mock ledger that simulates immutable storage.

## Project Structure

```
invoice-fraud-detector/
├── frontend/          # HTML pages + Tailwind + JS
├── backend/           # FastAPI app, services, AI, blockchain
├── sample_data/       # Test Excel generator
├── docker-compose.yml
├── Dockerfile
└── requirements.txt
```

## Production Notes

- Replace `JWT_SECRET` with a strong random value
- Configure real GST/MCA API keys in `.env`
- Enable HTTPS (SSL/TLS) via reverse proxy (nginx)
- Deploy Solidity contract and set `CONTRACT_ADDRESS`
- Install Tesseract OCR on the host for image/PDF extraction

## License

MIT — For demonstration and audit workflow prototyping.
