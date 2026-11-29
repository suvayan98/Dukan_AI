import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Ensure tests run with empty OPENAI_API_KEY (Demo Mode) and isolated SQLite DB
os.environ["OPENAI_API_KEY"] = ""
os.environ["DATABASE_URL"] = "sqlite:///./test_dukaanvoice.db"

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


TEST_DB_URL = "sqlite:///./test_dukaanvoice.db"
test_engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False}, future=True)


@event.listens_for(test_engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(autouse=True)
def setup_database():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture()
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def register_shop(client: TestClient, email: str, shop_name: str, name: str = "Owner") -> dict:
    resp = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "email": email,
            "password": "password123",
            "shop_name": shop_name,
            "phone": "9876543210",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()
