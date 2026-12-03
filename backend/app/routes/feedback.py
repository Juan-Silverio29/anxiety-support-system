from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from .. import auth, database, models, schemas

user_router = APIRouter(prefix="/api/feedback", tags=["comentarios"])
admin_router = APIRouter(
    prefix="/api/admin/feedback",
    tags=["administración"],
    dependencies=[Depends(auth.require_admin)],
)


@user_router.post(
    "/",
    response_model=schemas.FeedbackReceipt,
    status_code=status.HTTP_201_CREATED,
)
def submit_feedback(
    feedback_data: schemas.FeedbackCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    feedback = models.UserFeedback(
        category=feedback_data.category,
        message=feedback_data.message,
        contact_email=(
            str(feedback_data.contact_email)
            if feedback_data.contact_email is not None
            else None
        ),
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return feedback


@admin_router.get("/", response_model=schemas.AdminFeedbackPage)
def list_feedback(
    category: schemas.FeedbackCategory | None = None,
    status_filter: schemas.FeedbackStatus | None = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(database.get_db),
):
    query = db.query(models.UserFeedback)
    if category is not None:
        query = query.filter(models.UserFeedback.category == category)
    if status_filter is not None:
        query = query.filter(models.UserFeedback.status == status_filter)

    total = query.count()
    items = (
        query.order_by(models.UserFeedback.created_at.desc(), models.UserFeedback.id)
        .offset(skip)
        .limit(limit)
        .all()
    )
    return schemas.AdminFeedbackPage(items=items, total=total, skip=skip, limit=limit)


@admin_router.patch("/{feedback_id}/status", response_model=schemas.AdminFeedbackResponse)
def update_feedback_status(
    feedback_id: UUID,
    status_update: schemas.FeedbackStatusUpdate,
    db: Session = Depends(database.get_db),
):
    feedback = (
        db.query(models.UserFeedback)
        .filter(models.UserFeedback.id == feedback_id)
        .first()
    )
    if feedback is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comentario no encontrado.",
        )

    feedback.status = status_update.status
    db.commit()
    db.refresh(feedback)
    return feedback
