#main
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import engine
from . import models
from .routes import auth, mood, breathing

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Anxiety Monitoring API")

# CORS (permite conexión con React)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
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

print("DB URL:", engine.url)