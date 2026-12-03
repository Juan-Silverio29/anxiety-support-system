from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import auth, database, models, schemas

router = APIRouter(
    prefix="/api/admin",
    tags=["administración"],
    dependencies=[Depends(auth.require_admin)],
)

ELEVATED_AVERAGE_THRESHOLD = 6
ELEVATED_AVERAGE_WINDOW_DAYS = 30
ELEVATED_AVERAGE_MINIMUM_COHORT = 20


@router.get("/metrics", response_model=schemas.AdminMetricsResponse)
def get_admin_metrics(db: Session = Depends(database.get_db)):
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(days=ELEVATED_AVERAGE_WINDOW_DAYS)

    active_user_averages = (
        db.query(
            models.MoodLog.user_id.label("user_id"),
            func.avg(models.MoodLog.intensity_level).label("average_intensity"),
        )
        .join(models.User, models.User.id == models.MoodLog.user_id)
        .filter(
            models.User.is_active.is_(True),
            models.MoodLog.timestamp >= window_start,
            models.MoodLog.timestamp <= now,
        )
        .group_by(models.MoodLog.user_id)
        .subquery()
    )
    measured_users = (
        db.query(func.count())
        .select_from(active_user_averages)
        .scalar()
        or 0
    )
    elevated_users = (
        db.query(func.count())
        .select_from(active_user_averages)
        .filter(active_user_averages.c.average_intensity > ELEVATED_AVERAGE_THRESHOLD)
        .scalar()
        or 0
    )

    records_last_month = (
        db.query(func.count(models.MoodLog.id))
        .join(models.User, models.User.id == models.MoodLog.user_id)
        .filter(
            models.User.is_active.is_(True),
            models.MoodLog.timestamp >= window_start,
            models.MoodLog.timestamp <= now,
        )
        .scalar()
        or 0
    )
    total_accounts = db.query(func.count(models.User.id)).scalar() or 0
    enabled_accounts = (
        db.query(func.count(models.User.id))
        .filter(models.User.is_active.is_(True))
        .scalar()
        or 0
    )
    suppressed = measured_users < ELEVATED_AVERAGE_MINIMUM_COHORT

    return schemas.AdminMetricsResponse(
        total_accounts=total_accounts,
        enabled_accounts=enabled_accounts,
        average_records_per_week=round(records_last_month * 7 / ELEVATED_AVERAGE_WINDOW_DAYS, 2),
        elevated_average_percentage=(
            round(elevated_users * 100 / measured_users, 1)
            if not suppressed
            else None
        ),
        elevated_average_suppressed=suppressed,
        elevated_average_minimum_cohort=ELEVATED_AVERAGE_MINIMUM_COHORT,
        elevated_average_window_days=ELEVATED_AVERAGE_WINDOW_DAYS,
    )


@router.get("/users", response_model=schemas.AdminUserPage)
def list_users(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(database.get_db),
):
    query = db.query(models.User)
    total = query.count()
    users = (
        query.order_by(models.User.created_at.desc(), models.User.id)
        .offset(skip)
        .limit(limit)
        .all()
    )
    return schemas.AdminUserPage(items=users, total=total, skip=skip, limit=limit)


@router.patch("/users/{user_id}/status", response_model=schemas.AdminUserResponse)
def set_user_status(
    user_id: UUID,
    status_update: schemas.UserStatusUpdate,
    current_admin: models.User = Depends(auth.require_admin),
    db: Session = Depends(database.get_db),
):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")

    if not status_update.is_active:
        if user.id == current_admin.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="No puedes desactivar tu propia cuenta de administrador.",
            )
        if user.role == "admin":
            active_admins = (
                db.query(func.count(models.User.id))
                .filter(
                    models.User.role == "admin",
                    models.User.is_active.is_(True),
                )
                .scalar()
                or 0
            )
            if active_admins <= 1:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="No se puede desactivar al último administrador activo.",
                )
    elif user.role == "admin" and not user.is_active:
        active_admin_exists = (
            db.query(models.User.id)
            .filter(
                models.User.role == "admin",
                models.User.is_active.is_(True),
                models.User.id != user.id,
            )
            .first()
            is not None
        )
        if active_admin_exists:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Solo puede haber un administrador activo a la vez.",
            )

    user.is_active = status_update.is_active
    db.commit()
    db.refresh(user)
    return user


@router.get("/support-resources", response_model=list[schemas.SupportResourceResponse])
def list_support_resources(db: Session = Depends(database.get_db)):
    return (
        db.query(models.SupportResource)
        .order_by(models.SupportResource.country_region, models.SupportResource.name)
        .all()
    )


@router.post(
    "/support-resources",
    response_model=schemas.SupportResourceResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_support_resource(
    resource_data: schemas.SupportResourceWrite,
    db: Session = Depends(database.get_db),
):
    resource = models.SupportResource(**resource_data.model_dump())
    db.add(resource)
    db.commit()
    db.refresh(resource)
    return resource


@router.put(
    "/support-resources/{resource_id}",
    response_model=schemas.SupportResourceResponse,
)
def update_support_resource(
    resource_id: UUID,
    resource_data: schemas.SupportResourceWrite,
    db: Session = Depends(database.get_db),
):
    resource = (
        db.query(models.SupportResource)
        .filter(models.SupportResource.id == resource_id)
        .first()
    )
    if resource is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recurso no encontrado")

    for field, value in resource_data.model_dump().items():
        setattr(resource, field, value)
    db.commit()
    db.refresh(resource)
    return resource


@router.patch(
    "/support-resources/{resource_id}/status",
    response_model=schemas.SupportResourceResponse,
)
def set_support_resource_status(
    resource_id: UUID,
    status_update: schemas.SupportResourceStatusUpdate,
    db: Session = Depends(database.get_db),
):
    resource = (
        db.query(models.SupportResource)
        .filter(models.SupportResource.id == resource_id)
        .first()
    )
    if resource is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recurso no encontrado")

    resource.is_active = status_update.is_active
    db.commit()
    db.refresh(resource)
    return resource
