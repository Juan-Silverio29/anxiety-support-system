# schemas.py - Definición de esquemas de datos para el backend de FastAPI utilizando Pydantic
from pydantic import BaseModel, EmailStr, Field, model_validator
from pydantic import field_validator
from datetime import datetime
import re
from typing import Literal, Optional
from uuid import UUID

# User Schemas
class UserBase(BaseModel):
    email: EmailStr = Field(..., max_length=255)
    username: str = Field(..., min_length=3, max_length=100)

class UserCreate(UserBase):
    password: str = Field(..., min_length=8, max_length=256)
    password_confirm: str

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.password_confirm:
            raise ValueError("Las contraseñas no coinciden")
        return self

class UserResponse(BaseModel):
    id: UUID
    email: str
    username: str
    is_active: bool
    role: Literal["user", "admin"]
    created_at: datetime
    
    class Config:
        from_attributes = True

# Auth Schemas
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class AuthSessionResponse(BaseModel):
    access_token: Optional[str] = None
    token_type: Literal["bearer", "cookie"]

class TokenData(BaseModel):
    user_id: Optional[UUID] = None

class LoginRequest(BaseModel):
    email: EmailStr = Field(..., max_length=255)
    password: str

class UserUsernameUpdate(BaseModel):
    username: str = Field(..., min_length=3, max_length=100)

    @field_validator("username")
    @classmethod
    def trim_username(cls, value: str):
        value = value.strip()
        if not value:
            raise ValueError("El nombre no puede estar vacío")
        return value


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=1, max_length=8192)

# Mood Log Schemas
class MoodLogBase(BaseModel):
    intensity_level: int = Field(..., ge=1, le=10)
    context: Optional[str] = Field(default="", max_length=100)
    notes: Optional[str] = Field(default="", max_length=2000)

class MoodLogCreate(MoodLogBase):
    pass

class MoodLogResponse(MoodLogBase):
    id: UUID
    user_id: UUID
    timestamp: datetime
    
    class Config:
        from_attributes = True

class MoodLogStatistics(BaseModel):
    total_logs: int
    average_intensity: Optional[float]
    logs_this_week: int
    logs_this_month: int

# Breathing Session Schemas
class BreathingSessionBase(BaseModel):
    duration_seconds: int = Field(default=180, ge=60, le=600)

class BreathingSessionCreate(BreathingSessionBase):
    pass

class BreathingSessionResponse(BreathingSessionBase):
    id: UUID
    user_id: UUID
    completed: bool
    completed_at: Optional[datetime]
    created_at: datetime
    
    class Config:
        from_attributes = True

class MoodLogUpdate(BaseModel):
    intensity_level: Optional[int] = Field(None, ge=1, le=10)
    context: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = Field(None, max_length=2000)


class TrustedContactWrite(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    relationship: str = Field(..., min_length=1, max_length=80)
    phone: str = Field(..., min_length=9, max_length=32)
    note: str = Field(default="", max_length=500)

    @field_validator("name", "relationship", "note")
    @classmethod
    def trim_text(cls, value: str, info):
        value = value.strip()
        if info.field_name != "note" and not value:
            raise ValueError("Este campo no puede estar vacío")
        return value

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str):
        value = value.strip()
        if not re.fullmatch(r"\+[1-9][0-9\s().-]*", value):
            raise ValueError("Usa el formato internacional, por ejemplo +52 55 1234 5678")

        digits = re.sub(r"\D", "", value)
        if not 8 <= len(digits) <= 15:
            raise ValueError("El teléfono debe tener entre 8 y 15 dígitos, incluido el código de país")
        return f"+{digits}"


class TrustedContactResponse(BaseModel):
    id: UUID
    slot: int
    name: str
    relationship: str
    phone: str
    note: str
    created_at: datetime


class AdminMetricsResponse(BaseModel):
    total_accounts: int
    enabled_accounts: int
    average_records_per_week: float
    elevated_average_percentage: Optional[float]
    elevated_average_suppressed: bool
    elevated_average_minimum_cohort: int
    elevated_average_window_days: int


class AdminUserResponse(BaseModel):
    id: UUID
    email: str
    created_at: datetime
    is_active: bool
    role: Literal["user", "admin"]

    class Config:
        from_attributes = True


class AdminUserPage(BaseModel):
    items: list[AdminUserResponse]
    total: int
    skip: int
    limit: int


class UserStatusUpdate(BaseModel):
    is_active: bool


class SupportResourceWrite(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=3, max_length=40)
    hours: str = Field(..., min_length=1, max_length=120)
    country_region: str = Field(..., min_length=2, max_length=100)

    @field_validator("name", "hours", "country_region")
    @classmethod
    def trim_required_text(cls, value: str):
        value = value.strip()
        if not value:
            raise ValueError("Este campo no puede estar vacío")
        return value

    @field_validator("phone")
    @classmethod
    def validate_resource_phone(cls, value: str):
        value = value.strip()
        if not re.fullmatch(r"\+?[0-9][0-9\s().-]*", value):
            raise ValueError("Escribe un teléfono válido con números y formato internacional opcional")
        return value


class SupportResourceResponse(BaseModel):
    id: UUID
    name: str
    phone: str
    hours: str
    country_region: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class SupportResourceStatusUpdate(BaseModel):
    is_active: bool


FeedbackCategory = Literal[
    "Sugerencia de mejora",
    "Reportar un problema",
    "Comentario general",
]
FeedbackStatus = Literal["pending", "reviewed", "resolved"]


class FeedbackCreate(BaseModel):
    category: FeedbackCategory
    message: str = Field(..., min_length=10, max_length=2000)
    contact_email: Optional[EmailStr] = None

    @field_validator("message")
    @classmethod
    def trim_feedback_message(cls, value: str):
        value = value.strip()
        if len(value) < 10:
            raise ValueError("Escribe al menos 10 caracteres.")
        return value


class FeedbackReceipt(BaseModel):
    id: UUID
    created_at: datetime


class AdminFeedbackResponse(BaseModel):
    id: UUID
    category: FeedbackCategory
    message: str
    contact_email: Optional[EmailStr]
    status: FeedbackStatus
    created_at: datetime

    class Config:
        from_attributes = True


class AdminFeedbackPage(BaseModel):
    items: list[AdminFeedbackResponse]
    total: int
    skip: int
    limit: int


class FeedbackStatusUpdate(BaseModel):
    status: FeedbackStatus


class PulseSurveyCreate(BaseModel):
    question: str = Field(..., min_length=8, max_length=300)
    options: list[str] = Field(..., min_length=2, max_length=6)

    @field_validator("question")
    @classmethod
    def trim_survey_question(cls, value: str):
        value = value.strip()
        if len(value) < 8:
            raise ValueError("Escribe una pregunta de al menos 8 caracteres.")
        return value

    @field_validator("options")
    @classmethod
    def normalize_survey_options(cls, values: list[str]):
        normalized = [value.strip() for value in values]
        if any(not value or len(value) > 100 for value in normalized):
            raise ValueError("Cada opción debe contener entre 1 y 100 caracteres.")
        if len({value.casefold() for value in normalized}) != len(normalized):
            raise ValueError("Las opciones deben ser distintas.")
        return normalized


class PulseSurveyStatusUpdate(BaseModel):
    is_active: bool


class PulseSurveyVoteCreate(BaseModel):
    answer: str = Field(..., min_length=1, max_length=100)

    @field_validator("answer")
    @classmethod
    def trim_survey_answer(cls, value: str):
        value = value.strip()
        if not value:
            raise ValueError("Selecciona una opción.")
        return value


class PulseSurveyUserResponse(BaseModel):
    id: UUID
    question: str
    options: list[str]
    has_voted: bool


class PulseSurveyVoteReceipt(BaseModel):
    recorded: bool


class PulseSurveyResult(BaseModel):
    option: str
    votes: int
    percentage: float


class AIReframeRequest(BaseModel):
    thought: str = Field(..., min_length=10, max_length=400)

    @field_validator("thought")
    @classmethod
    def trim_thought(cls, value: str):
        value = value.strip()
        if not 10 <= len(value) <= 400:
            raise ValueError("El pensamiento debe tener entre 10 y 400 caracteres.")
        return value


class AIReframeResponse(BaseModel):
    response: str
    is_crisis: bool = False
    support_resources: list[dict[str, str]] = Field(default_factory=list)


class AdminPulseSurveyResponse(BaseModel):
    id: UUID
    question: str
    options: list[str]
    is_active: bool
    created_at: datetime
    total_votes: int
    results: list[PulseSurveyResult]