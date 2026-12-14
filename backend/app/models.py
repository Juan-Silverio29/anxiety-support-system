# models.py - Definición de modelos de datos para el backend de FastAPI utilizando 

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from .database import Base
import uuid

class User(Base):
    __tablename__ = "users"
    
    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, index=True, nullable=False)
    username = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    role = Column(String(20), nullable=False, default="user", server_default="user")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    mood_logs = relationship("MoodLog", back_populates="user", cascade="all, delete-orphan")
    breathing_sessions = relationship("BreathingSession", back_populates="user", cascade="all, delete-orphan")
    trusted_contacts = relationship(
        "TrustedContact",
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="TrustedContact.slot",
    )

class MoodLog(Base):
    __tablename__ = "mood_logs"
    
    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False)
    intensity_level = Column(Integer, nullable=False)
    context = Column(String(100), default="")
    notes = Column(Text, default="")
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    user = relationship("User", back_populates="mood_logs")

class BreathingSession(Base):
    __tablename__ = "breathing_sessions"
    
    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False)
    duration_seconds = Column(Integer, default=180)
    completed = Column(Boolean, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    user = relationship("User", back_populates="breathing_sessions")


class TrustedContact(Base):
    __tablename__ = "trusted_contacts"
    __table_args__ = (
        CheckConstraint("slot BETWEEN 1 AND 3", name="ck_trusted_contacts_slot"),
        UniqueConstraint("user_id", "slot", name="uq_trusted_contacts_user_slot"),
    )

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    slot = Column(Integer, nullable=False)
    name_ciphertext = Column(Text, nullable=False)
    relationship_ciphertext = Column(Text, nullable=False)
    phone_ciphertext = Column(Text, nullable=False)
    note_ciphertext = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="trusted_contacts")


class SupportResource(Base):
    __tablename__ = "support_resources"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(120), nullable=False)
    phone = Column(String(40), nullable=False)
    hours = Column(String(120), nullable=False)
    country_region = Column(String(100), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default="1")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class UserFeedback(Base):
    __tablename__ = "user_feedback"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    category = Column(String(60), nullable=False)
    message = Column(Text, nullable=False)
    contact_email = Column(String(255), nullable=True)
    status = Column(String(20), nullable=False, default="pending", server_default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PulseSurvey(Base):
    __tablename__ = "pulse_surveys"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question = Column(String(300), nullable=False)
    options = Column(JSON, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    votes = relationship(
        "PulseSurveyVote",
        back_populates="survey",
        cascade="all, delete-orphan",
    )


class PulseSurveyVote(Base):
    __tablename__ = "pulse_survey_votes"
    __table_args__ = (
        UniqueConstraint("survey_id", "user_id", name="uq_pulse_survey_user_vote"),
    )

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    survey_id = Column(
        Uuid(as_uuid=True),
        ForeignKey("pulse_surveys.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    answer = Column(String(100), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    survey = relationship("PulseSurvey", back_populates="votes")


class AIReframeDailyUsage(Base):
    __tablename__ = "ai_reframe_daily_usage"
    __table_args__ = (
        UniqueConstraint("user_id", "usage_date", name="uq_ai_reframe_user_day"),
    )

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    usage_date = Column(String(10), nullable=False)
    request_count = Column(Integer, nullable=False, default=1, server_default="1")