from .config import get_settings

settings = get_settings()
print("DATABASE:", settings.DATABASE_URL)
print("SECRET:", settings.SECRET_KEY)