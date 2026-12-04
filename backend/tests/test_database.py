import unittest
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker

from app import models
from app.database import Base, create_database_engine, resolve_database_url
from app.seed_data import _seed_if_empty


class DatabaseConfigurationTests(unittest.TestCase):
    def test_normalizes_legacy_postgres_scheme_and_preserves_query(self):
        url = resolve_database_url(
            "postgres://user:secret@db.example/app?sslmode=require",
            "production",
        )
        self.assertEqual(
            url,
            "postgresql+psycopg2://user:secret@db.example/app?sslmode=require",
        )

    def test_normalizes_postgresql_scheme_to_installed_driver(self):
        configured_url = "postgresql://user:secret@db.example/app?sslmode=require"
        self.assertEqual(
            resolve_database_url(configured_url, "production"),
            "postgresql+psycopg2://user:secret@db.example/app?sslmode=require",
        )

    def test_defaults_to_repository_sqlite_database_outside_production(self):
        url = resolve_database_url(None, "development")
        self.assertIsInstance(url, URL)
        self.assertEqual(
            url.database,
            str(Path(__file__).resolve().parents[2] / "anxiety.db"),
        )

    def test_requires_database_url_in_production(self):
        with self.assertRaisesRegex(RuntimeError, "DATABASE_URL"):
            resolve_database_url(None, "production")

    def test_thread_option_is_only_passed_to_sqlite(self):
        with patch("app.database.create_engine") as create_engine_mock:
            create_database_engine("sqlite://", "development")
            create_engine_mock.assert_called_once_with(
                "sqlite://",
                connect_args={"check_same_thread": False},
            )

        with patch("app.database.create_engine") as create_engine_mock:
            create_database_engine(
                "postgresql+psycopg2://user:secret@db.example/app",
                "production",
            )
            create_engine_mock.assert_called_once_with(
                "postgresql+psycopg2://user:secret@db.example/app",
                connect_args={},
                pool_pre_ping=True,
                pool_recycle=280,
            )

    def test_support_resource_seed_is_idempotent(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(bind=engine)
        session_factory = sessionmaker(bind=engine)

        try:
            with session_factory() as session:
                _seed_if_empty(session)
                self.assertEqual(session.query(models.SupportResource).count(), 2)

                _seed_if_empty(session)
                self.assertEqual(session.query(models.SupportResource).count(), 2)
        finally:
            Base.metadata.drop_all(bind=engine)
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
