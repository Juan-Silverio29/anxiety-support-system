from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import database, models, schemas

router = APIRouter(prefix="/api/support-resources", tags=["recursos de apoyo"])


@router.get("/", response_model=list[schemas.SupportResourceResponse])
def list_active_support_resources(db: Session = Depends(database.get_db)):
    return (
        db.query(models.SupportResource)
        .filter(models.SupportResource.is_active.is_(True))
        .order_by(models.SupportResource.country_region, models.SupportResource.name)
        .all()
    )
