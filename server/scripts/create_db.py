"""Create the database named in DATABASE_URL (idempotent); for local dev and CI bootstrap."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import psycopg
from sqlalchemy.engine import make_url

from app.config import settings


def main() -> int:
    url = make_url(settings.database_url)
    dbname = url.database
    conninfo = {
        "host": url.host,
        "port": url.port or 5432,
        "user": url.username,
        "password": url.password,
        "dbname": "postgres",
    }
    with psycopg.connect(**conninfo, autocommit=True) as conn:
        exists = conn.execute("select 1 from pg_database where datname = %s", (dbname,)).fetchone()
        if exists:
            print(f"database {dbname} already exists")
            return 0
        conn.execute(f'create database "{dbname}"')
        print(f"database {dbname} created")
    return 0


if __name__ == "__main__":
    sys.exit(main())
