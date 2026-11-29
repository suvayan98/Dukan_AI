from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, engine
from app.routers import (
    auth,
    customers,
    dashboard,
    employees,
    payments,
    products,
    reports,
    settings as settings_router,
    transactions,
    voice,
    whatsapp,
)

app_settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="DukaanVoice API",
    description="AI-powered voice billing and udhaar management backend for Indian kirana stores",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "dukaanvoice-backend",
        "demo_mode": not app_settings.openai_configured,
    }


app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(voice.router)
app.include_router(customers.router)
app.include_router(products.router)
app.include_router(transactions.router)
app.include_router(payments.router)
app.include_router(reports.router)
app.include_router(settings_router.router)
app.include_router(employees.router)
app.include_router(whatsapp.router)
