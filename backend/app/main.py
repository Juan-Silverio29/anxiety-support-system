#main
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import engine
from . import models
from .routes import auth, mood, breathing

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Anxiety Monitoring API")

# CORS (permite conexión con React)
# En desarrollo se permiten puertos locales de Vite/CRA (5173-5175, 3000).
# En producción, definir CORS_ORIGINS en .env separados por comas.
import os

_default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

_cors_env = os.getenv("CORS_ORIGINS")
allow_origins = [o.strip() for o in _cors_env.split(",")] if _cors_env else _default_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(auth.router)
app.include_router(mood.router)
app.include_router(breathing.router)

@app.get("/")
def home():
    return {"message": "Anxiety Support API running"}