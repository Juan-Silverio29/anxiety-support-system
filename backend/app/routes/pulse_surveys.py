from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import auth, database, models, schemas

user_router = APIRouter(prefix="/api/pulse-surveys", tags=["encuestas de bienestar"])
admin_router = APIRouter(
    prefix="/api/admin/pulse-surveys",
    tags=["administración"],
    dependencies=[Depends(auth.require_admin)],
)


def _admin_survey_response(
    survey: models.PulseSurvey,
    db: Session,
) -> schemas.AdminPulseSurveyResponse:
    counts = dict(
        db.query(models.PulseSurveyVote.answer, func.count(models.PulseSurveyVote.id))
        .filter(models.PulseSurveyVote.survey_id == survey.id)
        .group_by(models.PulseSurveyVote.answer)
        .all()
    )
    total_votes = sum(counts.values())
    results = [
        schemas.PulseSurveyResult(
            option=option,
            votes=counts.get(option, 0),
            percentage=round(counts.get(option, 0) * 100 / total_votes, 1)
            if total_votes
            else 0.0,
        )
        for option in survey.options
    ]
    return schemas.AdminPulseSurveyResponse(
        id=survey.id,
        question=survey.question,
        options=survey.options,
        is_active=survey.is_active,
        created_at=survey.created_at,
        total_votes=total_votes,
        results=results,
    )


@user_router.get("/active", response_model=schemas.PulseSurveyUserResponse | None)
def get_active_survey(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    survey = (
        db.query(models.PulseSurvey)
        .filter(models.PulseSurvey.is_active.is_(True))
        .order_by(models.PulseSurvey.created_at.desc(), models.PulseSurvey.id)
        .first()
    )
    if survey is None:
        return None

    has_voted = (
        db.query(models.PulseSurveyVote.id)
        .filter(
            models.PulseSurveyVote.survey_id == survey.id,
            models.PulseSurveyVote.user_id == current_user.id,
        )
        .first()
        is not None
    )
    return schemas.PulseSurveyUserResponse(
        id=survey.id,
        question=survey.question,
        options=survey.options,
        has_voted=has_voted,
    )


@user_router.post(
    "/{survey_id}/votes",
    response_model=schemas.PulseSurveyVoteReceipt,
    status_code=status.HTTP_201_CREATED,
)
def submit_survey_vote(
    survey_id: UUID,
    vote_data: schemas.PulseSurveyVoteCreate,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    survey = (
        db.query(models.PulseSurvey)
        .filter(
            models.PulseSurvey.id == survey_id,
            models.PulseSurvey.is_active.is_(True),
        )
        .first()
    )
    if survey is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Esta encuesta ya no está disponible.",
        )
    if vote_data.answer not in survey.options:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La respuesta no corresponde a una opción de esta encuesta.",
        )

    vote = models.PulseSurveyVote(
        survey_id=survey.id,
        user_id=current_user.id,
        answer=vote_data.answer,
    )
    db.add(vote)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya registraste tu respuesta a esta encuesta.",
        ) from error
    return schemas.PulseSurveyVoteReceipt(recorded=True)


@admin_router.get("/", response_model=list[schemas.AdminPulseSurveyResponse])
def list_surveys(
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(database.get_db),
):
    surveys = (
        db.query(models.PulseSurvey)
        .order_by(models.PulseSurvey.created_at.desc(), models.PulseSurvey.id)
        .limit(limit)
        .all()
    )
    return [_admin_survey_response(survey, db) for survey in surveys]


@admin_router.post(
    "/",
    response_model=schemas.AdminPulseSurveyResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_survey(
    survey_data: schemas.PulseSurveyCreate,
    db: Session = Depends(database.get_db),
):
    db.query(models.PulseSurvey).filter(
        models.PulseSurvey.is_active.is_(True)
    ).update({models.PulseSurvey.is_active: False}, synchronize_session=False)
    survey = models.PulseSurvey(
        question=survey_data.question,
        options=survey_data.options,
        is_active=True,
    )
    db.add(survey)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pudo activar la encuesta; actualiza e inténtalo de nuevo.",
        ) from error
    db.refresh(survey)
    return _admin_survey_response(survey, db)


@admin_router.patch(
    "/{survey_id}/status",
    response_model=schemas.AdminPulseSurveyResponse,
)
def update_survey_status(
    survey_id: UUID,
    status_update: schemas.PulseSurveyStatusUpdate,
    db: Session = Depends(database.get_db),
):
    survey = db.query(models.PulseSurvey).filter(models.PulseSurvey.id == survey_id).first()
    if survey is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Encuesta no encontrada.",
        )

    if status_update.is_active:
        db.query(models.PulseSurvey).filter(
            models.PulseSurvey.id != survey_id,
            models.PulseSurvey.is_active.is_(True),
        ).update({models.PulseSurvey.is_active: False}, synchronize_session=False)
    survey.is_active = status_update.is_active
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pudo cambiar el estado de la encuesta.",
        ) from error
    db.refresh(survey)
    return _admin_survey_response(survey, db)
