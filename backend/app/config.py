from pydantic_settings import BaseSettings
from functools import lru_cache
from dotenv import load_dotenv
import os

# 🔥 CARGA FORZADA DEL .env
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

@lru_cache()
def get_settings():
    return Settings()