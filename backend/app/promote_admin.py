import argparse
import sys

from sqlalchemy import func

from . import models
from .database import Base, SessionLocal, engine
from .migrations import migrate_schema


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Promueve de forma interactiva una cuenta existente a administrador."
    )
    parser.add_argument("--email", required=True, help="Correo exacto de la cuenta existente")
    args = parser.parse_args()

    migrate_schema(engine)
    Base.metadata.create_all(bind=engine)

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
        if user.role == "admin":
            print("La cuenta ya tiene rol de administrador.")
            return 0

        user.role = "admin"
        db.commit()
        print("Rol de administrador asignado.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
