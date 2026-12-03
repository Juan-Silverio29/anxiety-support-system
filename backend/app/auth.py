# auth.py - Funciones de autenticación para el backend de FastAPI

from datetime import datetime, timedelta
from typing import Optional
from uuid import UUID
import hashlib

from jose import JWTError, jwt
from passlib.context import CryptContext

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer

from sqlalchemy.orm import Session

from . import models, database
from .config import get_settings
settings = get_settings()

# Configuración de hash de contraseña (bcrypt puro, sin prehash)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Configuración OAuth2
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# Verificar contraseña
def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica con bcrypt. Compatibilidad: si falla, intenta el esquema
    antiguo (SHA-256 prehash) y re-hashea al esquema nuevo si coincide."""
    try:
        if pwd_context.verify(plain_password, hashed_password):
            return True
    except ValueError:
        pass

    # Esquema legacy: bcrypt sobre el hex SHA-256 del password
    legacy = hashlib.sha256(plain_password.encode()).hexdigest()
    try:
        if pwd_context.verify(legacy, hashed_password):
            # Re-hashear al esquema nuevo la próxima verificación
            hashed_password = pwd_context.hash(plain_password)
            return True
    except ValueError:
        pass
    return False


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


# Crear token JWT
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()

    expire = datetime.utcnow() + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )

    to_encode.update({"exp": expire})

    encoded_jwt = jwt.encode(
        to_encode,
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM
    )

    return encoded_jwt


# Obtener usuario actual desde el token
def get_current_user(
    request: Request,
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(database.get_db)
) -> models.User:

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    credential = token
    if credential is None and settings.AUTH_COOKIE_ENABLED:
        credential = request.cookies.get(settings.AUTH_COOKIE_NAME)
    if credential is None:
        raise credentials_exception

    try:
        payload = jwt.decode(
            credential,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM]
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise credentials_exception

        # 🔥 Convertir el string del token a UUID
        user_id = UUID(user_id)

    except (JWTError, ValueError):
        raise credentials_exception

    user = db.query(models.User).filter(models.User.id == user_id).first()

    if user is None or not user.is_active:
        raise credentials_exception

    return user


def require_admin(
    current_user: models.User = Depends(get_current_user)
) -> models.User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requieren permisos de administrador",
        )
    return current_user
