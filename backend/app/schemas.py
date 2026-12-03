# schemas.py - Definición de esquemas de datos para el backend de FastAPI utilizando Pydantic
from pydantic import BaseModel, EmailStr, Field, model_validator
from datetime import datetime
from typing import Optional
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
    created_at: datetime
    
    class Config:
        from_attributes = True

# Auth Schemas
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class TokenData(BaseModel):
    user_id: Optional[UUID] = None

class LoginRequest(BaseModel):
    email: EmailStr = Field(..., max_length=255)
    password: str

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