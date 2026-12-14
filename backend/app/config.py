from pydantic_settings import BaseSettings
from functools import lru_cache
from dotenv import load_dotenv
import os
from typing import Literal

from pydantic import EmailStr, SecretStr, model_validator

# 🔥 CARGA FORZADA DEL .env
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

class Settings(BaseSettings):
    DATABASE_URL: str | None = None
    APP_ENV: Literal["development", "production"] = "development"
    SECRET_KEY: str
    CONTACTS_ENCRYPTION_KEY: str
    ALLOWED_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174,"
        "http://localhost:5175,http://127.0.0.1:5175,"
        "http://localhost:3000,http://127.0.0.1:3000"
    )
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    AUTH_COOKIE_ENABLED: bool = False
    AUTH_COOKIE_NAME: str = "anxiety_session"
    AUTH_COOKIE_SECURE: bool = True
    AUTH_COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    AUTH_COOKIE_DOMAIN: str | None = None
    INITIAL_ADMIN_EMAIL: EmailStr | None = None
    INITIAL_ADMIN_PASSWORD: SecretStr | None = None
    GOOGLE_CLIENT_ID: str | None = None
    GEMINI_API_KEY: str | None = None

    @model_validator(mode="after")
    def validate_security_settings(self):
        if (
            self.AUTH_COOKIE_ENABLED
            and self.AUTH_COOKIE_SAMESITE == "none"
            and not self.AUTH_COOKIE_SECURE
        ):
            raise ValueError("SameSite=None requiere AUTH_COOKIE_SECURE=true")
        if self.INITIAL_ADMIN_PASSWORD:
            password = self.INITIAL_ADMIN_PASSWORD.get_secret_value()
            if self.INITIAL_ADMIN_EMAIL is None:
                raise ValueError("INITIAL_ADMIN_PASSWORD requiere INITIAL_ADMIN_EMAIL")
            if not 8 <= len(password) <= 256:
                raise ValueError("INITIAL_ADMIN_PASSWORD debe tener entre 8 y 256 caracteres")
        return self

@lru_cache()
def get_settings():
    return Settings()