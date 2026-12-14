import json
import logging
import unicodedata
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import auth, database, models, schemas
from ..config import get_settings

router = APIRouter(prefix="/api/ai", tags=["guía de reflexión"])
settings = get_settings()
logger = logging.getLogger(__name__)
DAILY_REQUEST_LIMIT = 5
GEMINI_TIMEOUT_SECONDS = 12

SYSTEM_INSTRUCTION = (
    "Eres una guía de reflexión emocional segura, cálida y no diagnóstica. "
    "Responde siempre en español, con tono empático y máximo 120 palabras. "
    "Valida la emoción sin minimizarla, ayuda a identificar qué está bajo el control "
    "de la persona hoy y sugiere una sola herramienta de la app: respiración 4-7-8, "
    "grounding 5-4-3-2-1 o burbujas de calma. No diagnostiques, no recetes ni "
    "recomiendes medicamentos y no des consejos médicos. Si detectas autolesión, "
    "suicidio o una crisis grave, no continúes con la reflexión: indica que busque "
    "apoyo humano y servicios de emergencia de inmediato."
)

CRISIS_RESOURCES = [
    {
        "name": "Emergencias",
        "phone": "911",
        "description": "México, Estados Unidos y Canadá; si hay peligro inmediato.",
    },
    {
        "name": "Línea de la Vida",
        "phone": "800 911 2000",
        "description": "México; apoyo emocional.",
    },
    {
        "name": "988 Suicide & Crisis Lifeline",
        "phone": "988",
        "description": "Estados Unidos y Canadá; llamada o mensaje de texto.",
    },
]

CRISIS_PHRASES = (
    "suicid",
    "quitarme la vida",
    "acabar con mi vida",
    "no quiero vivir",
    "no quiero seguir viviendo",
    "quiero morir",
    "me quiero morir",
    "hacerme dano",
    "me hare dano",
    "me hago dano",
    "lastimarme",
    "autolesion",
    "me voy a matar",
    "quiero matarme",
)


def _google_error_message(error: HTTPError, api_key: str) -> str:
    try:
        payload = json.loads(error.read())
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        payload = None

    google_error = payload.get("error") if isinstance(payload, dict) else None
    message = google_error.get("message") if isinstance(google_error, dict) else None
    if not isinstance(message, str) or not message:
        message = str(error.msg or "Google no proporcionó un mensaje de error.")
    if api_key:
        message = message.replace(api_key, "[REDACTED]")
    return message


def _extract_gemini_text(payload: object) -> str:
    if not isinstance(payload, dict):
        return ""
    candidates = payload.get("candidates")
    if not isinstance(candidates, list) or not candidates or not isinstance(candidates[0], dict):
        return ""

    content = candidates[0].get("content")
    if not isinstance(content, dict):
        return ""
    parts = content.get("parts")
    if isinstance(parts, dict):
        parts = [parts]
    if not isinstance(parts, list):
        return ""

    text_parts = [
        part["text"]
        for part in parts
        if isinstance(part, dict)
        and part.get("thought") is not True
        and isinstance(part.get("text"), str)
    ]
    return "".join(text_parts).strip()


def _normalize_for_crisis_check(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value.casefold())
    return "".join(character for character in normalized if not unicodedata.combining(character))


def _is_crisis_message(thought: str) -> bool:
    normalized = _normalize_for_crisis_check(thought)
    return any(phrase in normalized for phrase in CRISIS_PHRASES)


def _consume_daily_request(db: Session, user_id, usage_date: str) -> None:
    usage = (
        db.query(models.AIReframeDailyUsage)
        .filter(
            models.AIReframeDailyUsage.user_id == user_id,
            models.AIReframeDailyUsage.usage_date == usage_date,
        )
        .first()
    )
    if usage is None:
        db.add(
            models.AIReframeDailyUsage(
                user_id=user_id,
                usage_date=usage_date,
                request_count=1,
            )
        )
        try:
            db.commit()
            return
        except IntegrityError:
            db.rollback()

    result = db.execute(
        update(models.AIReframeDailyUsage)
        .where(
            models.AIReframeDailyUsage.user_id == user_id,
            models.AIReframeDailyUsage.usage_date == usage_date,
            models.AIReframeDailyUsage.request_count < DAILY_REQUEST_LIMIT,
        )
        .values(
            request_count=models.AIReframeDailyUsage.request_count + 1
        )
    )
    if result.rowcount == 0:
        db.rollback()
        raise HTTPException(
            status_code=429,
            detail="Alcanzaste el límite diario de reflexiones. Puedes volver a intentarlo mañana.",
        )
    db.commit()


def _generate_gemini_reflection(thought: str, api_key: str) -> str:
    endpoint = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "gemini-2.5-flash:generateContent"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
        "contents": [{"parts": [{"text": thought}]}],
        "generationConfig": {"temperature": 0.5, "maxOutputTokens": 220},
    }
    request = Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    try:
        with urlopen(request, timeout=GEMINI_TIMEOUT_SECONDS) as response:
            result = json.loads(response.read())
    except HTTPError as error:
        message = _google_error_message(error, api_key)
        logger.error("Gemini request failed (HTTP %s): %s", error.code, message)
        if error.code == 429:
            raise HTTPException(
                status_code=503,
                detail="La guía de reflexión no está disponible por el momento. Inténtalo más tarde.",
            ) from error
        raise HTTPException(
            status_code=502,
            detail="No pudimos preparar una reflexión ahora. Inténtalo más tarde.",
        ) from error
    except (URLError, TimeoutError, json.JSONDecodeError) as error:
        safe_message = str(error).replace(api_key, "[REDACTED]") if api_key else str(error)
        logger.error("Gemini request or response failed: %s", safe_message)
        raise HTTPException(
            status_code=502,
            detail="La guía de reflexión tardó demasiado o no respondió. Inténtalo más tarde.",
        ) from error

    text = _extract_gemini_text(result)
    if not text:
        raise HTTPException(
            status_code=502,
            detail="La guía de reflexión no pudo generar una respuesta. Inténtalo más tarde.",
        )
    return " ".join(text.split()[:120])


@router.post("/reframe", response_model=schemas.AIReframeResponse)
def reframe_thought(
    request: schemas.AIReframeRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    if _is_crisis_message(request.thought):
        return schemas.AIReframeResponse(
            response=(
                "Siento que estés pasando por esto. No tienes que afrontarlo a solas. "
                "Si hay peligro inmediato, llama al 911 o acude a urgencias. Si puedes, "
                "contacta ahora a alguien de confianza y quédate con esa persona."
            ),
            is_crisis=True,
            support_resources=CRISIS_RESOURCES,
        )

    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail=(
                "La guía IA está temporalmente desactivada porque falta configurar "
                "GEMINI_API_KEY. Puedes usar Respiración 4-7-8 o Grounding 5-4-3-2-1."
            ),
        )

    usage_date = datetime.now(timezone.utc).date().isoformat()
    _consume_daily_request(db, current_user.id, usage_date)
    response = _generate_gemini_reflection(request.thought, api_key)
    return schemas.AIReframeResponse(response=response)
