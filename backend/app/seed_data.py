from sqlalchemy.orm import Session

from . import auth, models
from .config import get_settings
from .database import SessionLocal
from sqlalchemy import func
from uuid import uuid4

DEFAULT_SUPPORT_RESOURCES = (
    {
        "name": "Línea de la Vida",
        "phone": "800 911 2000",
        "hours": "Gratuita, 24/7",
        "country_region": "México",
    },
    {
        "name": "Emergencias",
        "phone": "911",
        "hours": "24/7",
        "country_region": "México",
    },
)


def seed_default_support_resources() -> None:
    with SessionLocal() as db:
        _seed_if_empty(db)


def _seed_if_empty(db: Session) -> None:
    if db.query(models.SupportResource.id).limit(1).first():
        return
    db.add_all(
        models.SupportResource(**resource)
        for resource in DEFAULT_SUPPORT_RESOURCES
    )
    db.commit()


def ensure_initial_admin() -> None:
    settings = get_settings()
    initial_email = (
        str(settings.INITIAL_ADMIN_EMAIL)
        if settings.INITIAL_ADMIN_EMAIL is not None
        else None
    )
    initial_password = (
        settings.INITIAL_ADMIN_PASSWORD.get_secret_value()
        if settings.INITIAL_ADMIN_PASSWORD is not None
        else None
    )
    with SessionLocal() as db:
        _ensure_single_active_admin(db, initial_email, initial_password)


def _ensure_single_active_admin(
    db: Session,
    initial_email: str | None,
    initial_password: str | None,
) -> None:
    active_admins = (
        db.query(models.User)
        .filter(models.User.role == "admin", models.User.is_active.is_(True))
        .order_by(models.User.created_at, models.User.id)
        .all()
    )
    owner = None

    if initial_email is not None:
        owner = (
            db.query(models.User)
            .filter(func.lower(models.User.email) == initial_email.lower())
            .first()
        )
        if owner is None:
            if initial_password is None:
                raise RuntimeError(
                    "INITIAL_ADMIN_EMAIL no tiene cuenta. Regístrala primero o define "
                    "INITIAL_ADMIN_PASSWORD para crearla durante el arranque."
                )
            owner = models.User(
                email=initial_email,
                username=f"owner_{uuid4().hex[:12]}",
                hashed_password=auth.get_password_hash(initial_password),
                is_active=False,
                role="user",
            )
            db.add(owner)
            db.flush()
    elif active_admins:
        owner = active_admins[0]

    for existing_admin in active_admins:
        if owner is not None and existing_admin.id != owner.id:
            existing_admin.role = "user"

    db.flush()
    if initial_email is not None:
        owner.is_active = True
        owner.role = "admin"
    db.commit()
