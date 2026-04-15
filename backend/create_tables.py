from app.database import engine
from app.models import Base

print("🚀 INICIANDO SCRIPT...")

print("🔗 DB URL:", engine.url)

Base.metadata.create_all(bind=engine)

print("✅ TABLAS CREADAS")