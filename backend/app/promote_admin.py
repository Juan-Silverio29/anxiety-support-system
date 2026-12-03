import argparse
import sys

from sqlalchemy import func

from . import models
from .config import get_settings
from .database import Base, SessionLocal, engine
from .migrations import migrate_feature_constraints, migrate_schema
from .seed_data import _ensure_single_active_admin


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Promueve de forma interactiva una cuenta existente a administrador."
    )
    parser.add_argument("--email", required=True, help="Correo exacto de la cuenta existente")
    args = parser.parse_args()

    migrate_schema(engine)
    Base.metadata.create_all(bind=engine)
    settings = get_settings()
    if (
        settings.INITIAL_ADMIN_EMAIL is not None
        and settings.INITIAL_ADMIN_EMAIL.lower() != args.email.lower()
    ):
        print("Solo la cuenta configurada en INITIAL_ADMIN_EMAIL puede ser administradora.")
        return 1

    print(f"Se otorgará el rol de administrador a: {args.email}")
    if not sys.stdin.isatty():
        print("Ejecuta este comando desde una terminal interactiva para confirmar.")
        return 2
    confirmation = input("Escribe exactamente el correo para confirmar: ").strip()
    if confirmation != args.email:
        print("Confirmación incorrecta; no se realizaron cambios.")
        return 1

    with SessionLocal() as db:
        user = (
            db.query(models.User)
            .filter(func.lower(models.User.email) == args.email.lower())
            .first()
        )
        if user is None:
            print("No existe una cuenta con ese correo; no se realizaron cambios.")
            return 1
        if not user.is_active:
            print("La cuenta está desactivada; actívala antes de promoverla.")
            return 1
        _ensure_single_active_admin(db, user.email, None)
        migrate_feature_constraints(engine)
        print("Rol de administrador asignado; las demás cuentas admin activas fueron restringidas.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
