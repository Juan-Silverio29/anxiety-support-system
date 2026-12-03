# mood.py - Rutas para gestionar registros de estado de ánimo en el backend de FastAPI
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta, timezone
from uuid import UUID
from .. import models, schemas, auth, database

router = APIRouter(prefix="/api/mood", tags=["estado de ánimo"])

@router.get("/", response_model=list[schemas.MoodLogResponse])
def get_mood_logs(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    return db.query(models.MoodLog).filter(
        models.MoodLog.user_id == current_user.id
    ).order_by(
        models.MoodLog.timestamp.desc(),
        models.MoodLog.id.desc()
    ).offset(skip).limit(limit).all()

@router.post("/", response_model=schemas.MoodLogResponse)
def create_mood_log(
    mood_log: schemas.MoodLogCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    db_mood_log = models.MoodLog(
        user_id=current_user.id,
        intensity_level=mood_log.intensity_level,
        context=mood_log.context,
        notes=mood_log.notes
    )
    db.add(db_mood_log)
    db.commit()
    db.refresh(db_mood_log)
    return db_mood_log

@router.get("/statistics", response_model=schemas.MoodLogStatistics)
def get_mood_statistics(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    logs = db.query(models.MoodLog).filter(models.MoodLog.user_id == current_user.id)

    total_logs = logs.count()
    avg_intensity = logs.with_entities(func.avg(models.MoodLog.intensity_level)).scalar()

    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)
    month_ago = now - timedelta(days=30)

    logs_this_week = logs.filter(models.MoodLog.timestamp >= week_ago).count()
    logs_this_month = logs.filter(models.MoodLog.timestamp >= month_ago).count()

    return schemas.MoodLogStatistics(
        total_logs=total_logs,
        average_intensity=avg_intensity,
        logs_this_week=logs_this_week,
        logs_this_month=logs_this_month
    )

@router.delete("/{mood_log_id}")
def delete_mood_log(
    mood_log_id: UUID,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    db_mood_log = db.query(models.MoodLog).filter(
        models.MoodLog.id == mood_log_id,
        models.MoodLog.user_id == current_user.id
    ).first()
    if not db_mood_log:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    db.delete(db_mood_log)
    db.commit()
    return {"message": "Registro eliminado"}

@router.patch("/{mood_log_id}", response_model=schemas.MoodLogResponse)
def update_mood(
    mood_log_id: UUID,
    data: schemas.MoodLogUpdate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    db_mood_log = db.query(models.MoodLog).filter(
        models.MoodLog.id == mood_log_id,
        models.MoodLog.user_id == current_user.id
    ).first()

    if not db_mood_log:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if data.intensity_level is not None:
        db_mood_log.intensity_level = data.intensity_level

    if data.context is not None:
        db_mood_log.context = data.context

    if data.notes is not None:
        db_mood_log.notes = data.notes

    db.commit()
    db.refresh(db_mood_log)

    return db_mood_log