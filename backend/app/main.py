#main
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .database import engine
from . import models
from .config import get_settings
from .migrations import migrate_feature_constraints, migrate_schema
from .seed_data import ensure_initial_admin, seed_default_support_resources
from .routes import (
    admin,
    ai_guide,
    auth,
    breathing,
    feedback,
    mood,
    pulse_surveys,
    support_resources,
    trusted_contacts,
)

migrate_schema(engine)
models.Base.metadata.create_all(bind=engine)
seed_default_support_resources()
ensure_initial_admin()
migrate_feature_constraints(engine)

app = FastAPI(title="Anxiety Monitoring API")

settings = get_settings()
allow_origins = [
    origin.strip().rstrip("/")
    for origin in settings.ALLOWED_ORIGINS.split(",")
    if origin.strip()
]
if not allow_origins or "*" in allow_origins:
    raise ValueError("ALLOWED_ORIGINS debe contener orígenes explícitos, separados por comas.")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

@app.middleware("http")
async def validate_cookie_request_origin(request: Request, call_next):
    unsafe_method = request.method not in {"GET", "HEAD", "OPTIONS"}
    has_bearer_auth = bool(request.headers.get("authorization"))
    if settings.AUTH_COOKIE_ENABLED and unsafe_method and not has_bearer_auth:
        origin = request.headers.get("origin", "").rstrip("/")
        if origin not in allow_origins:
            return JSONResponse(
                status_code=403,
                content={"detail": "Origen no autorizado para una solicitud con sesión de cookie."},
            )
    return await call_next(request)

# Routers
app.include_router(auth.router)
app.include_router(ai_guide.router)
app.include_router(mood.router)
app.include_router(breathing.router)
app.include_router(trusted_contacts.router)
app.include_router(admin.router)
app.include_router(support_resources.router)
app.include_router(feedback.user_router)
app.include_router(feedback.admin_router)
app.include_router(pulse_surveys.user_router)
app.include_router(pulse_surveys.admin_router)

@app.get("/")
def home():
    return {"message": "Anxiety Support API running"}


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}