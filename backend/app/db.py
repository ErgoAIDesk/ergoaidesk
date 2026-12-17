from collections.abc import Iterator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from .config import get_settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str):
    kwargs = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if ":memory:" in url or url == "sqlite://":
            kwargs["poolclass"] = StaticPool
    return create_engine(url, **kwargs)


engine = make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


# Kolom yang ditambahkan setelah rilis awal. create_all() tidak mengubah tabel yang sudah ada,
# sehingga basis data lama diberi kolom baru secara otomatis (aman diulang).
_ADDED_COLUMNS = {
    "analysis_sessions": [("view", "VARCHAR(10) NOT NULL DEFAULT 'lateral'"), ("coverage", "JSON")],
}


def ensure_columns(eng=None) -> list[str]:
    eng = eng or engine
    added: list[str] = []
    insp = inspect(eng)
    for table, cols in _ADDED_COLUMNS.items():
        if not insp.has_table(table):
            continue
        have = {c["name"] for c in insp.get_columns(table)}
        for name, ddl in cols:
            if name not in have:
                typ = ddl.replace("JSON", "JSONB") if eng.dialect.name == "postgresql" else ddl
                with eng.begin() as conn:
                    conn.execute(text(f'ALTER TABLE {table} ADD COLUMN {name} {typ}'))
                added.append(f"{table}.{name}")
    return added


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
