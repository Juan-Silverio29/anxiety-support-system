# breathing.py - Rutas para gestionar sesiones de respiración en el backend de FastAPI

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from uuid import UUID

from .. import models, schemas, auth, database

router = APIRouter(prefix="/api/breathing", tags=["respiración"])


@router.get("/", response_model=list[schemas.BreathingSessionResponse])
def get_breathing_sessions(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    return db.query(models.BreathingSession).filter(
        models.BreathingSession.user_id == current_user.id
    ).order_by(
        models.BreathingSession.created_at.desc(),
        models.BreathingSession.id.desc()
    ).offset(skip).limit(limit).all()


@router.post("/", response_model=schemas.BreathingSessionResponse)
def create_breathing_session(
    session: schemas.BreathingSessionCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    db_session = models.BreathingSession(
        user_id=current_user.id,
        duration_seconds=session.duration_seconds
    )

    db.add(db_session)
    db.commit()
    db.refresh(db_session)

    return db_session


@router.post("/{session_id}/complete")
def complete_breathing_session(
    session_id: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):

    # 🔥 Convertir string a UUID
    try:
        session_uuid = UUID(session_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="ID de sesión inválido")

    db_session = db.query(models.BreathingSession).filter(
        models.BreathingSession.id == session_uuid,
        models.BreathingSession.user_id == current_user.id
    ).first()

    if not db_session:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    if not db_session.completed:
        db_session.completed = True
        db_session.completed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(db_session)

    return db_session