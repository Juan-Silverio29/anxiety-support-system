# schemas.py - Definición de esquemas de datos para el backend de FastAPI utilizando Pydantic
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime
from typing import Optional
from uuid import UUID

# User Schemas
class UserBase(BaseModel):
    email: EmailStr
    username: str

class UserCreate(UserBase):
    password: str = Field(..., min_length=8)
    password_confirm: str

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
    refresh_token: str
    token_type: str = "bearer"

class TokenData(BaseModel):
    user_id: Optional[UUID] = None

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

# Mood Log Schemas
class MoodLogBase(BaseModel):
    intensity_level: int = Field(..., ge=1, le=10)
    context: Optional[str] = ""
    notes: Optional[str] = ""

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
    context: Optional[str] = None
    notes: Optional[str] = None