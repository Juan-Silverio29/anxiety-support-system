# auth.py - Rutas de autenticación para el backend de FastAPI
#routes/auth.py
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from datetime import timedelta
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
    
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = auth.create_access_token(
        data={"sub": str(user.id)}, expires_delta=access_token_expires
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

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }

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