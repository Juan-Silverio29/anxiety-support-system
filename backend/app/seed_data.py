from sqlalchemy.orm import Session

from . import models
from .database import SessionLocal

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
