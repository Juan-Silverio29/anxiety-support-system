from dotenv import load_dotenv
import os

print("ANTES:", os.getenv("DATABASE_URL"))

load_dotenv(dotenv_path=r"C:\Users\Juan\anxiety_system\backend\.env")

print("DESPUÉS:", os.getenv("DATABASE_URL"))