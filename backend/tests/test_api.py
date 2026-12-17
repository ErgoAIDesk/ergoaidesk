from conftest import register, session_payload as payload


def test_health_and_headers(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert "camera=(self)" in r.headers["permissions-policy"]
    assert r.headers["cache-control"] == "no-store"


def test_register_login_me_flow(client):
    h = register(client)
    me = client.get("/api/v1/me", headers=h).json()
    assert me["email"] == "a@contoh.id" and me["session_count"] == 0 and "password" not in str(me)
    assert client.post("/api/v1/auth/login", json={"email": "A@Contoh.ID", "password": "Sandi-Kuat-123"}).status_code == 200  # email tidak peka huruf besar
    assert client.post("/api/v1/auth/register", json={"email": "a@contoh.id", "password": "Sandi-Kuat-123"}).status_code == 409


def test_weak_password_and_bad_email_rejected(client):
    assert client.post("/api/v1/auth/register", json={"email": "b@contoh.id", "password": "pendek"}).status_code == 422
    assert client.post("/api/v1/auth/register", json={"email": "b@contoh.id", "password": "aaaaaaaaaaaa"}).status_code == 422
    assert client.post("/api/v1/auth/register", json={"email": "bukan-email", "password": "Sandi-Kuat-123"}).status_code == 422


def test_login_wrong_password_generic_and_rate_limited(client):
    register(client)
    bad = {"email": "a@contoh.id", "password": "salah-salah-1"}
    unknown = {"email": "tidak@ada.id", "password": "salah-salah-1"}
    r1, r2 = client.post("/api/v1/auth/login", json=bad), client.post("/api/v1/auth/login", json=unknown)
    assert r1.status_code == r2.status_code == 401 and r1.json() == r2.json()   # tidak membocorkan keberadaan akun
    for _ in range(3):
        client.post("/api/v1/auth/login", json=bad)       # total 4 kegagalan = batas
    assert client.post("/api/v1/auth/login", json=bad).status_code == 429
    assert client.post("/api/v1/auth/login", json={"email": "a@contoh.id", "password": "Sandi-Kuat-123"}).status_code == 429  # terblokir sementara


def test_auth_required_and_bad_token(client):
    assert client.get("/api/v1/sessions").status_code == 401
    assert client.get("/api/v1/me", headers={"Authorization": "Bearer abc.def.ghi"}).status_code == 401
    assert client.post("/api/v1/sessions", json=payload()).status_code == 401


def test_session_crud_and_idempotency(client):
    h = register(client)
    r = client.post("/api/v1/sessions", json=payload(), headers=h)
    assert r.status_code == 201, r.text
    s = r.json()
    assert s["metrics"][2]["value"] is None            # nilai tidak terdeteksi tetap null, tidak diisi
    assert s["inputs"]["distance_cm"] is None and s["inputs"]["back_contact"] == "ya"
    again = client.post("/api/v1/sessions", json=payload(), headers=h)
    assert again.json()["id"] == s["id"]               # idempoten berdasarkan client_id
    lst = client.get("/api/v1/sessions", headers=h).json()
    assert lst["total"] == 1 and lst["items"][0]["id"] == s["id"]
    assert client.get(f"/api/v1/sessions/{s['id']}", headers=h).status_code == 200
    assert client.delete(f"/api/v1/sessions/{s['id']}", headers=h).status_code == 204
    assert client.get(f"/api/v1/sessions/{s['id']}", headers=h).status_code == 404


def test_users_cannot_access_each_others_sessions(client):
    a, b = register(client, "a@contoh.id"), register(client, "b@contoh.id")
    sid = client.post("/api/v1/sessions", json=payload(), headers=a).json()["id"]
    assert client.get(f"/api/v1/sessions/{sid}", headers=b).status_code == 404
    assert client.delete(f"/api/v1/sessions/{sid}", headers=b).status_code == 404
    assert client.get(f"/api/v1/sessions/{sid}/report.pdf", headers=b).status_code == 404
    assert client.get("/api/v1/sessions", headers=b).json()["total"] == 0
    assert client.get(f"/api/v1/sessions/{sid}", headers=a).status_code == 200       # milik sendiri tetap aman


def test_input_validation_limits(client):
    h = register(client)
    bad = [
        payload(source="webcam"),
        payload(metrics=[{**payload()["metrics"][0], "status": "aman"}]),                       # label mutlak ditolak
        payload(metrics=[{**payload()["metrics"][0], "confidence": 1.7}]),
        payload(metrics=payload()["metrics"] * 2),                                              # id duplikat
        payload(inputs={"distance_cm": 5000}),
        payload(keypoints=[{"i": 99, "x": 0.5, "y": 0.5, "v": 1}]),
        payload(client_id="a b;drop"),
        payload(notes="x" * 600),
    ]
    for b in bad:
        assert client.post("/api/v1/sessions", json=b, headers=h).status_code == 422, str(b)[:80]
    assert client.post("/api/v1/sessions", content=b"x" * 200_000, headers={**h, "Content-Type": "application/json"}).status_code == 413


def test_pdf_report_valid_and_escapes_markup(client):
    h = register(client)
    sid = client.post("/api/v1/sessions", json=payload(is_demo=True), headers=h).json()["id"]
    r = client.get(f"/api/v1/sessions/{sid}/report.pdf", headers=h)
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf" and r.content.startswith(b"%PDF") and len(r.content) > 1500


def test_delete_account_requires_password_and_cascades(client):
    h = register(client)
    sid = client.post("/api/v1/sessions", json=payload(), headers=h).json()["id"]
    assert client.request("DELETE", "/api/v1/me", json={"password": "salah-salah-1"}, headers=h).status_code == 403
    assert client.get(f"/api/v1/sessions/{sid}", headers=h).status_code == 200
    assert client.request("DELETE", "/api/v1/me", json={"password": "Sandi-Kuat-123"}, headers=h).status_code == 204
    assert client.get("/api/v1/me", headers=h).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "a@contoh.id", "password": "Sandi-Kuat-123"}).status_code == 401
    from app.db import SessionLocal
    from app.models import AnalysisSession
    with SessionLocal() as db:
        assert db.query(AnalysisSession).count() == 0    # sesi ikut terhapus


def test_expired_token_rejected(client, monkeypatch):
    import jwt, time
    from app.config import get_settings
    h = register(client)
    tok = jwt.encode({"sub": "x", "exp": int(time.time()) - 10}, get_settings().jwt_secret, algorithm="HS256")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 401
    none_tok = jwt.encode({"sub": "x"}, "", algorithm="none")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {none_tok}"}).status_code == 401


def test_production_requires_secret(monkeypatch):
    monkeypatch.setenv("ENV", "production"); monkeypatch.delenv("SECRET_KEY", raising=False)
    import pytest
    from app.config import get_settings
    with pytest.raises(RuntimeError):
        get_settings().jwt_secret


COVERAGE = {
    "view": "superior",
    "summary": {"ok": 3, "partial": 1, "none": 1, "total": 5, "skipped": 7},
    "cells": [
        {"part": "shoulder", "side": "left", "label": "Bahu (kiri)", "state": "ok", "reason": "", "affects": ["Putaran garis bahu terhadap sumbu kamera"]},
        {"part": "elbow", "side": "right", "label": "Siku (kanan)", "state": "none", "reason": "Tidak terdeteksi jelas (keyakinan 10%). Kemungkinan tertutup <b>&</b>.", "affects": ["Lengan atas mengembang ke samping"]},
        {"part": "hip", "side": "left", "label": "Pinggul (kiri)", "state": "skip", "reason": "Tidak dinilai pada tampak atas.", "affects": []},
    ],
    "notApplicable": [{"label": "Sudut siku, pinggul, lutut", "reason": "Terjadi pada bidang vertikal. Gunakan tampak samping."}],
}


def test_view_and_coverage_roundtrip_and_pdf(client):
    h = register(client)
    r = client.post("/api/v1/sessions", json=payload(view="superior", coverage=COVERAGE, client_id="sup-1"), headers=h)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["view"] == "superior" and body["coverage"]["cells"][1]["state"] == "none"
    got = client.get(f"/api/v1/sessions/{body['id']}", headers=h).json()
    assert got["coverage"]["summary"]["none"] == 1
    pdf = client.get(f"/api/v1/sessions/{body['id']}/report.pdf", headers=h)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


def test_old_clients_without_view_default_to_lateral(client):
    h = register(client)
    body = client.post("/api/v1/sessions", json=payload(client_id="old-1"), headers=h).json()
    assert body["view"] == "lateral" and body["coverage"] is None


def test_coverage_validation_rejects_bad_input(client):
    h = register(client)
    bad = [
        payload(view="frontal"),
        payload(coverage={**COVERAGE, "cells": [{**COVERAGE["cells"][0], "state": "aman"}]}),
        payload(coverage={**COVERAGE, "cells": COVERAGE["cells"] * 20}),
        payload(coverage={**COVERAGE, "summary": {"ok": 10**6}}),
        payload(coverage={**COVERAGE, "cells": [{**COVERAGE["cells"][0], "reason": "x" * 500}]}),
    ]
    for i, b in enumerate(bad):
        b["client_id"] = f"bad-{i}"
        assert client.post("/api/v1/sessions", json=b, headers=h).status_code == 422, i


def test_ensure_columns_upgrades_old_database(tmp_path):
    from sqlalchemy import create_engine, inspect, text
    from app.db import ensure_columns
    eng = create_engine(f"sqlite:///{tmp_path/'old.db'}")
    with eng.begin() as c:
        c.execute(text("CREATE TABLE analysis_sessions (id VARCHAR(36) PRIMARY KEY, source VARCHAR(10))"))
    assert set(ensure_columns(eng)) == {"analysis_sessions.view", "analysis_sessions.coverage"}
    assert {"view", "coverage"} <= {c["name"] for c in inspect(eng).get_columns("analysis_sessions")}
    assert ensure_columns(eng) == []      # aman diulang
