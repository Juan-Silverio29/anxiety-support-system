from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def migrate_schema(engine: Engine) -> None:
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return

    user_columns = {column["name"] for column in inspector.get_columns("users")}
    if "role" not in user_columns:
        with engine.begin() as connection:
            connection.execute(
                text("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user'")
            )


def migrate_feature_constraints(engine: Engine) -> None:
    tables = set(inspect(engine).get_table_names())
    with engine.begin() as connection:
        if "users" in tables:
            connection.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_users_single_active_admin "
                    "ON users (role) WHERE role = 'admin' AND is_active = TRUE"
                )
            )
        if "pulse_surveys" in tables:
            connection.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_pulse_surveys_single_active "
                    "ON pulse_surveys (is_active) WHERE is_active = TRUE"
                )
            )
