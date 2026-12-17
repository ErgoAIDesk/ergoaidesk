import os, sys
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite://"            # memori, terisolasi
os.environ["SECRET_KEY"] = "x" * 40
os.environ["SERVE_WEB"] = "false"
os.environ["LOGIN_MAX_FAILURES"] = "4"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.db import Base, engine
from app.security import limiter


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine); Base.metadata.create_all(engine); limiter.fails.clear()
    with TestClient(app) as c:
        yield c


def register(client, email="a@contoh.id", password="Sandi-Kuat-123"):
    r = client.post("/api/v1/auth/register", json={"email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def session_payload(**over):
    p = {
        "client_id": "c-1", "source": "camera", "is_demo": False, "created_at": "2026-12-17T10:00:00Z",
        "model_name": "MediaPipe BlazePose", "model_version": "pose-js 0.5", "thresholds_version": "2026.12-awal-1",
        "overall": {"sesuai": 1, "perlu_diperhatikan": 1, "belum_dapat_dinilai": 1, "text": "Skrining awal: contoh."},
        "quality": [{"id": "light", "state": "baik", "text": "ok"}],
        "metrics": [
            {"id": "elbow", "label": "Sudut siku", "unit": "°", "value": 104, "status": "sesuai", "basis": "terdeteksi", "confidence": 0.93, "range": [90, 120], "reason": "Siku 104° dalam rentang.", "recommendation": None},
            {"id": "hip", "label": "Sudut pinggul", "unit": "°", "value": 84, "status": "perlu_diperhatikan", "basis": "perkiraan", "confidence": 0.6, "range": [90, 135], "reason": "Di luar rentang <b>&</b>.", "recommendation": "Naikkan dudukan."},
            {"id": "distance", "label": "Jarak monitor", "unit": "cm", "value": None, "status": "belum_dapat_dinilai", "basis": "tidak_dapat_dinilai", "confidence": None, "range": [50, 100], "reason": "Belum dapat diukur.", "recommendation": None},
        ],
        "inputs": {"distance_cm": "", "monitor_height": "", "back_contact": "ya", "foot_support": ""},
        "keypoints": [{"i": 11, "x": 0.4, "y": 0.3, "v": 0.9}],
    }
    p.update(over); return p
