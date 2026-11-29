# DukaanVoice — AI-Powered Voice-Based Shop Management System

DukaanVoice helps small Indian shopkeepers manage customer purchases, credit (*udhaar*), payments, inventory, and sales analytics using natural voice commands in Hindi, English, and Hinglish.

> **Important:** Live AI speech-to-text and LLM extraction require an internet connection and a valid `OPENAI_API_KEY`. When `OPENAI_API_KEY` is not configured, DukaanVoice runs in a clearly labeled **Demo Mode** with a built-in Hinglish/Hindi/English rule-based parser so you can test the entire workflow end-to-end.

---

## Architecture

- **Frontend (`frontend/`)**: React, TypeScript, Vite, Tailwind CSS, Lucide icons, Framer Motion, Recharts, PWA (`manifest.json` + service worker), English & Hindi (`EN` / `हिं`) UI toggle, Dark Mode, and mobile-first one-handed navigation.
- **Backend (`backend/`)**: Python, FastAPI, SQLAlchemy ORM, Alembic migrations, MySQL (with SQLite fallback for local development/testing), JWT + bcrypt authentication, OpenAI transcription (`gpt-4o-transcribe` / `whisper-1`) + structured JSON extraction.
- **Database**: 9 relational tables (`shops`, `users`, `customers`, `products`, `transactions`, `transaction_items`, `payments`, `voice_records`, `audit_logs`) with `DECIMAL(12,2)` money columns, foreign keys, indexes, and strict `shop_id` multi-tenant isolation.

---

## Quick Start

### 1. Environment Configuration

Copy `.env.example` to `.env` (or `backend/.env`) and configure:

```env
DATABASE_URL=mysql+pymysql://root:password@127.0.0.1:3306/dukaanvoice
# Or for local SQLite testing:
# DATABASE_URL=sqlite:///./dukaanvoice.db

JWT_SECRET=change-this-to-a-long-random-secret
OPENAI_API_KEY=
OPENAI_TRANSCRIBE_MODEL=gpt-4o-transcribe
OPENAI_LLM_MODEL=gpt-4o-mini
DEMO_MODE=true
AUDIO_RETENTION_MINUTES=5
```

### 2. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head
python seed.py
uvicorn app.main:app --reload --port 8000
```

Demo shopkeeper account (seeded by `seed.py`):
- **Email**: `ramesh@sharmakirana.in`
- **Password**: `demo1234`
- Or click **"Demo Shopkeeper Login"** on the login screen.

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser (Vite proxies `/api/*` to `http://127.0.0.1:8000`).

---

## Running Tests

Backend test suite:
```bash
cd backend
.venv\Scripts\python -m pytest -v
```

Frontend type-check & production build:
```bash
cd frontend
npx tsc --noEmit
npm run build
```

---

## Core Workflow

1. **Press Microphone** on the Voice Entry page (or mobile bottom bar).
2. **Speak** naturally, e.g. *"Ramesh ne 2 kilo chawal 120 rupaye ka aur ek litre tel 150 rupaye ka liya udhaar mein"*.
3. **Review & Edit** the extracted customer, items, quantities, unit prices, total, and payment status (`Paid`, `Unpaid / Udhaar`, or `Partial`). Unverified transactions are never auto-saved.
4. **Confirm & Save** to atomically record the transaction, update the customer's purchase history and outstanding balance, and log an audit trail entry.
