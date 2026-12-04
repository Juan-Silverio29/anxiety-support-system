# database.py - Configuración de la base de datos para el backend de FastAPI
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.engine import Engine, URL, make_url
from sqlalchemy.orm import sessionmaker
from .config import get_settings

settings = get_settings()


def resolve_database_url(database_url: str | None, app_env: str) -> str | URL:
    if database_url and database_url.strip():
        database_url = database_url.strip()
        if database_url.startswith("postgres://"):
            database_url = "postgresql://" + database_url.removeprefix("postgres://")
        if database_url.startswith("postgresql://"):
            return "postgresql+psycopg2://" + database_url.removeprefix("postgresql://")
        return database_url

    if app_env == "production":
        raise RuntimeError("DATABASE_URL es obligatoria cuando APP_ENV=production")

    local_database = Path(__file__).resolve().parents[2] / "anxiety.db"
    return URL.create("sqlite", database=str(local_database))


def create_database_engine(database_url: str | None, app_env: str) -> Engine:
    resolved_url = resolve_database_url(database_url, app_env)
    connect_args = (
        {"check_same_thread": False}
        if make_url(resolved_url).get_backend_name() == "sqlite"
        else {}
    )
    engine_options = {}
    if make_url(resolved_url).get_backend_name() == "postgresql":
        # Neon/Render pueden cerrar conexiones inactivas; evita errores
        # "server closed the connection" tras el cold start del servicio.
        engine_options = {
            "pool_pre_ping": True,
            "pool_recycle": 280,
        }
    return create_engine(resolved_url, connect_args=connect_args, **engine_options)


engine = create_database_engine(settings.DATABASE_URL, settings.APP_ENV)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()