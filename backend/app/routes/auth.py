# auth.py - Rutas de autenticación para el backend de FastAPI
#routes/auth.py
import secrets
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from .. import models, schemas, auth, database
from ..config import get_settings

router = APIRouter(prefix="/api/auth", tags=["autenticación"])
settings = get_settings()

@router.post("/register", response_model=schemas.UserResponse)
def register(user: schemas.UserCreate, db: Session = Depends(database.get_db)):
    db_user = db.query(models.User).filter(models.User.email == user.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email ya registrado")

    db_username = db.query(models.User).filter(models.User.username == user.username).first()
    if db_username:
        raise HTTPException(status_code=400, detail="Nombre de usuario ya registrado")
    
    db_user = models.User(
        email=user.email,
        username=user.username,
        hashed_password=auth.get_password_hash(user.password)
    )
    db.add(db_user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="El correo o nombre de usuario ya está registrado"
        ) from error
    db.refresh(db_user)
    return db_user


def _create_auth_session(response: Response, user: models.User) -> dict:
    access_token = auth.create_access_token(
        data={"sub": str(user.id)},
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    if settings.AUTH_COOKIE_ENABLED:
        response.set_cookie(
            key=settings.AUTH_COOKIE_NAME,
            value=access_token,
            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            path="/api",
            domain=settings.AUTH_COOKIE_DOMAIN,
            secure=settings.AUTH_COOKIE_SECURE,
            httponly=True,
            samesite=settings.AUTH_COOKIE_SAMESITE,
        )
        return {"access_token": None, "token_type": "cookie"}
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/login", response_model=schemas.AuthSessionResponse)
def login(
    login_request: schemas.LoginRequest,
    response: Response,
    db: Session = Depends(database.get_db),
):
    user = db.query(models.User).filter(models.User.email == login_request.email).first()
    if (
        not user
        or not user.is_active
        or not auth.verify_password(login_request.password, user.hashed_password)
    ):
        raise HTTPException(status_code=401, detail="Credenciales inválidas")

    return _create_auth_session(response, user)


@router.post("/google", response_model=schemas.AuthSessionResponse)
def login_with_google(
    google_request: schemas.GoogleAuthRequest,
    response: Response,
    db: Session = Depends(database.get_db),
):
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="El inicio de sesión con Google no está configurado.",
        )

    try:
        claims = id_token.verify_oauth2_token(
            google_request.credential,
            GoogleRequest(),
            audience=settings.GOOGLE_CLIENT_ID,
        )
    except TransportError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No fue posible verificar la cuenta con Google. Inténtalo de nuevo.",
        ) from error
    except (GoogleAuthError, ValueError) as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La credencial de Google no es válida o expiró.",
        ) from error

    email_claim = claims.get("email")
    if not isinstance(email_claim, str) or claims.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google debe confirmar que el correo de la cuenta está verificado.",
        )

    email = email_claim.strip().lower()
    user = db.query(models.User).filter(func.lower(models.User.email) == email).first()
    if user is None:
        user = models.User(
            email=email,
            username=f"google_{uuid.uuid4().hex}",
            hashed_password=auth.get_password_hash(secrets.token_urlsafe(48)),
            role="user",
            is_active=True,
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError as error:
            db.rollback()
            user = db.query(models.User).filter(func.lower(models.User.email) == email).first()
            if user is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="No se pudo crear la cuenta con Google. Inténtalo de nuevo.",
                ) from error
        else:
            db.refresh(user)

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta cuenta está desactivada. Contacta al equipo de soporte.",
        )

    return _create_auth_session(response, user)

@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.status_code = status.HTTP_204_NO_CONTENT
    if settings.AUTH_COOKIE_ENABLED:
        response.delete_cookie(
            key=settings.AUTH_COOKIE_NAME,
            path="/api",
            domain=settings.AUTH_COOKIE_DOMAIN,
            secure=settings.AUTH_COOKIE_SECURE,
            httponly=True,
            samesite=settings.AUTH_COOKIE_SAMESITE,
        )
    return response

@router.get("/me", response_model=schemas.UserResponse)
def get_me(current_user: models.User = Depends(auth.get_current_user)):
    return current_user