import unittest

from sqlalchemy import create_engine, inspect, text

from app.migrations import migrate_schema


class SchemaMigrationTests(unittest.TestCase):
    def test_adds_default_user_role_to_existing_database_idempotently(self):
        engine = create_engine("sqlite://")
        with engine.begin() as connection:
            connection.execute(
                text("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL)")
            )
            connection.execute(
                text("INSERT INTO users (id, email) VALUES (1, 'existing@example.com')")
            )

        migrate_schema(engine)
        migrate_schema(engine)

        with engine.connect() as connection:
            role = connection.execute(
                text("SELECT role FROM users WHERE id = 1")
            ).scalar_one()
        self.assertEqual(role, "user")
        self.assertIn("role", {column["name"] for column in inspect(engine).get_columns("users")})
        engine.dispose()

    def test_skips_migration_when_users_table_does_not_exist(self):
        engine = create_engine("sqlite://")

        migrate_schema(engine)

        self.assertEqual(inspect(engine).get_table_names(), [])
        engine.dispose()


if __name__ == "__main__":
    unittest.main()
