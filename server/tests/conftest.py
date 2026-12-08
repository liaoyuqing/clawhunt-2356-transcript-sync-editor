from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.db import Base, get_session
from app.main import app
from app.seed import seed_projects


def _test_database_url() -> str:
    url = make_url(os.environ.get("TEST_DATABASE_URL", settings.database_url))
    if os.environ.get("TEST_DATABASE_URL"):
        return url.render_as_string(hide_password=False)
    return url.set(database=f"{url.database}_test").render_as_string(hide_password=False)


def _ensure_database(url: str) -> None:
    parsed = make_url(url)
    admin_url = parsed.set(database="postgres")
    engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with engine.connect() as conn:
        exists = conn.execute(
            text("select 1 from pg_database where datname = :name"), {"name": parsed.database}
        ).scalar()
        if not exists:
            conn.execute(text(f'create database "{parsed.database}"'))
    engine.dispose()


@pytest.fixture(scope="session")
def engine():
    url = _test_database_url()
    _ensure_database(url)
    eng = create_engine(url, pool_pre_ping=True)
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture(scope="session")
def session_factory(engine):
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture()
def seeded(session_factory):
    with session_factory() as session:
        seed_projects(session)
    return session_factory


@pytest.fixture()
def client(seeded):
    def override() -> object:
        session = seeded()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_session] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(scope="session")
def mock_path() -> Path:
    return Path(__file__).resolve().parents[2] / "src" / "mocks" / "transcript-800.json"
