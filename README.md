# DukaanVoice — AI-Powered Voice-Based Shop Management System

DukaanVoice helps small Indian shopkeepers (*kirana*, general, and retail stores) manage customer purchases, credit (*udhaar*), payments, inventory, staff, and sales analytics using natural voice commands in **Hindi, English, and Hinglish**.

> **Connectivity & Demo Mode:** Live speech-to-text (`gpt-4o-transcribe` / `whisper-1`) and LLM structured extraction require an internet connection and a valid `OPENAI_API_KEY`. When `OPENAI_API_KEY` is not set, DukaanVoice runs in a clearly labeled **Demo Mode** using a built-in Hinglish/Hindi/English parser so the full workflow can be tested locally.

---

## Features

### Core Shop & Voice Billing
- **Voice-First Billing & Confirmation:** Record audio in the browser, preview playback and transcription, and review/edit an itemized confirmation card before saving. Unverified financial transactions are **never** auto-saved.
- **Multi-Customer Voice Entry:** Process multiple customers in a single recording (e.g., *"Ramesh ne pav kilo chawal liya aur Suresh ne 1 litre tel udhaar liya"*), automatically splitting them into separate editable confirmation cards.
- **Smart Customer Recognition:** Matches existing customers by name, phone number, or customer ID (`#id`), surfacing candidate matches to prevent duplicate records.
- **Hindi & Hinglish Intelligence:** Understands natural Hindi, English, and Hinglish quantities (`pav`/`pao` = 0.25, `aadha` = 0.5, `sava` = 1.25, `dedh` = 1.5, `dhai` = 2.5, `do litre`) and local product aliases.
- **Smart Voice Commands:** Supports commands such as:
  - *"Show Ramesh's outstanding balance"*
  - *"Suresh paid 500 rupees"* *(opens confirmation before saving)*
  - *"Show today's sales"*
  - *"Undo my last transaction"* *(opens confirmation before reversing)*
  - *"Show customers with pending payments"*

### Udhaar, Inventory, Insights & Operations
- **Advanced Udhaar Management:** Full and partial payments, customer-wise credit history, automatic balance updates, printable statements, and payment reminders.
- **WhatsApp Business API Integration:** Send receipts, payment reminders, and outstanding balances via the official Meta WhatsApp Cloud API (`whatsapp_logs` audit trail; reports `not_configured` if credentials are not set).
- **Inventory Management:** Automatic stock deduction on confirmed sales, stock restoration on transaction reversal, manual Stock In/Out/Adjustment movements (`stock_movements`), `cost_price` tracking, and `low_stock_threshold` alerts.
- **AI Business Insights:** Best-selling products, highest outstanding customers, daily vs. monthly analysis, estimated profit using `cost_price`, and smart restocking suggestions.
- **Offline Support:** Queues confirmed transactions in `localStorage` with an `idempotency_key` during network interruptions, auto-syncs when connectivity returns, and displays sync status (`Synced` / `X pending sync`).
- **Employee Management & RBAC:** `owner`, `manager`, and `cashier` roles with permission checks and `recorded_by_name` tracking on transactions and payments.
- **Customer Loyalty:** Tracks `purchase_count`, lifetime purchases, and `loyalty_points` (1 point per ₹100 spent, reversed on transaction reversal).
- **PWA, i18n & Reports:** Installable Android PWA, English / Hindi (`EN` / `हिं`) UI toggle, light/dark mode, Recharts analytics, CSV export, JSON backup/restore, and `audit_logs`.

---

## Project Structure

```text
Scler_wisperflow/
├── .env.example                 # Root environment variable template
├── README.md
├── backend/
│   ├── alembic/                 # Database migrations (0001_initial_schema, 0002_advanced_features)
│   ├── alembic.ini
│   ├── requirements.txt
│   ├── seed.py                  # Optional sample shop/customer/product seeder
│   ├── tests/                   # Pytest suite (auth, isolation, voice, transactions, reports)
│   └── app/
│       ├── auth.py              # Bcrypt hashing, JWT (HS256), RBAC dependencies
│       ├── config.py            # Pydantic settings (.env loader)
│       ├── database.py          # SQLAlchemy engine & session (MySQL or SQLite)
│       ├── main.py              # FastAPI app, CORS, router registration
│       ├── models.py            # 11 relational tables with shop_id isolation
│       ├── schemas.py           # Pydantic v2 request/response schemas
│       ├── routers/             # auth, customers, dashboard, employees, payments, products, reports, settings, transactions, voice, whatsapp
│       └── services/            # ai_service.py, audit_service.py, whatsapp_service.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── tailwind.config.js
    ├── vite.config.ts           # Proxies /api -> http://127.0.0.1:8000 in local dev
    ├── public/
    │   ├── _redirects           # SPA fallback (/* /index.html 200) for Cloudflare Pages
    │   ├── manifest.json        # PWA manifest
    │   └── sw.js                # Service worker
    └── src/
        ├── api/client.ts        # Typed fetch client (uses VITE_API_URL or /api)
        ├── components/          # Layout.tsx, Modal.tsx
        ├── context/             # AppContext.tsx, AuthContext.tsx
        ├── i18n/                # English & Hindi translations
        ├── pages/               # Auth, Dashboard, VoiceEntry, Customers, Udhaar, Products, Transactions, Reports, Settings
        ├── types/               # TypeScript interfaces
        └── utils/               # format.ts, offlineQueue.ts
```

---

## Environment Variables

Copy `.env.example` to `.env` in the repository root (or `backend/.env`):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | No | `sqlite:///./dukaanvoice.db` | SQLAlchemy DB URL. Use `mysql+pymysql://user:pass@host:3306/dukaanvoice` for MySQL. |
| `JWT_SECRET_KEY` | Yes (prod) | `dev-insecure-secret-change-in-production` | Secret key for signing `HS256` JWT tokens. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `1440` | JWT expiration time in minutes (default 24 hours). |
| `OPENAI_API_KEY` | No | `""` | OpenAI API key for live Whisper transcription & LLM extraction. Leave empty for Demo Mode. |
| `OPENAI_TRANSCRIBE_MODEL` | No | `gpt-4o-transcribe` | Primary OpenAI transcription model (`whisper-1` also supported). |
| `OPENAI_FALLBACK_TRANSCRIBE_MODEL` | No | `whisper-1` | Fallback transcription model. |
| `OPENAI_CHAT_MODEL` | No | `gpt-4o-mini` | LLM model used for structured JSON transaction extraction. |
| `AUDIO_RETENTION_MINUTES` | No | `0` | Audio file retention before deletion (`0` deletes immediately after transcription). |
| `CORS_ORIGINS` | Yes (prod) | `http://localhost:5173,...` | Comma-separated allowed frontend origins (e.g. `https://your-site.pages.dev`). |
| `WHATSAPP_ACCESS_TOKEN` | No | `""` | Meta WhatsApp Cloud API permanent/system access token. |
| `WHATSAPP_PHONE_NUMBER_ID` | No | `""` | Meta WhatsApp Business Phone Number ID. |
| `WHATSAPP_API_VERSION` | No | `v20.0` | Meta Graph API version. |
| `VITE_API_URL` | Yes (prod) | `/api` | Frontend build-time env var pointing to deployed backend (e.g. `https://api.example.com/api`). |

---

## Local Development Setup

### 1. Backend (FastAPI)

> **Important:** Always run `alembic` and `uvicorn` from inside the `backend/` directory when using the default SQLite path (`sqlite:///./dukaanvoice.db`) so it reads `backend/dukaanvoice.db`.

```bash
cd backend
python -m venv .venv

# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head

# Optional: seed sample Sharma Kirana Store data
python seed.py

# Start backend server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

API documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser. In local dev, `vite.config.ts` automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 3. Authentication

DukaanVoice uses self-hosted **Email + Password** authentication (`bcrypt` + `JWT`):
- Click **Register** on the login screen (`POST /api/auth/register`) to create your own shop and owner account.
- Or sign in with any existing account (`POST /api/auth/login`).
- If you ran `seed.py`, a sample owner account is created: `ramesh@sharmakirana.in` / `demo1234`.

---

## Deployment Guide (Cloudflare Pages + Backend)

Cloudflare Pages hosts **only the static React frontend** (`frontend/dist`). It cannot run Python/FastAPI or store a database.

### Step 1: Deploy the Backend & Database
1. Deploy `backend/` to a Python host such as **Render**, **Railway**, **Fly.io**, or a VPS.
2. Attach a persistent database (**MySQL** or **PostgreSQL**) and set `DATABASE_URL` in the backend environment variables.
3. Run migrations on startup or release: `alembic upgrade head`.
4. Set `JWT_SECRET_KEY` and add your Cloudflare Pages URL to `CORS_ORIGINS`:
   ```text
   CORS_ORIGINS=https://scler-wisperflow.pages.dev
   ```
   *(For quick local testing with a live Cloudflare frontend, you can also expose your local backend via `cloudflared tunnel --url http://127.0.0.1:8000`.)*

### Step 2: Configure Cloudflare Pages
In **Cloudflare Dashboard → Workers & Pages → Your Project → Settings → Builds & deployments**:
- **Root directory:** `frontend`
- **Build command:** `npm run build`
- **Build output directory:** `dist`

In **Settings → Environment variables**, add:
- **Name:** `VITE_API_URL`
- **Value:** `https://<your-deployed-backend-url>/api`

Then trigger a **Retry deployment** (Vite embeds `VITE_API_URL` at build time).

> **Troubleshooting `405 Method Not Allowed`:** If registration or login returns `405`, `VITE_API_URL` was not set before building, causing `POST /api/auth/register` to hit Cloudflare Pages' static file server instead of your FastAPI backend.

---

## API Overview

| Group | Endpoints |
| --- | --- |
| **Health** | `GET /api/health` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| **Dashboard** | `GET /api/dashboard/summary` |
| **Voice AI** | `POST /api/voice/process`, `POST /api/voice/parse-text`, `POST /api/voice/command`, `GET /api/voice/history` |
| **Customers** | `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/{id}` |
| **Products & Stock** | `GET/POST /api/products`, `PUT/DELETE /api/products/{id}`, `POST /api/products/{id}/stock`, `GET /api/products/stock-movements`, `GET /api/products/low-stock` |
| **Transactions** | `GET/POST /api/transactions`, `GET/PUT /api/transactions/{id}`, `POST /api/transactions/{id}/reverse` |
| **Udhaar & Payments** | `GET /api/udhaar/summary`, `GET/POST /api/payments` |
| **Reports & Insights** | `GET /api/reports/analytics`, `GET /api/reports/insights`, `GET /api/reports/export` |
| **WhatsApp** | `GET /api/whatsapp/status`, `GET /api/whatsapp/logs`, `POST /api/whatsapp/send-receipt`, `POST /api/whatsapp/send-reminder`, `POST /api/whatsapp/share-balance` |
| **Employees** | `GET/POST /api/employees`, `PATCH/DELETE /api/employees/{id}` |
| **Settings & Audit** | `GET/PUT /api/settings/shop`, `GET /api/settings/backup`, `POST /api/settings/restore`, `GET /api/audit-logs` |

---

## Testing & Verification

Run the backend test suite:
```bash
cd backend
.venv\Scripts\python.exe -m pytest -v
```

Run the frontend type-check and production build:
```bash
cd frontend
npx tsc --noEmit
npm run build
```
