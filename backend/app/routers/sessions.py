from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import AnalysisSession, User
from ..report import build_pdf
from ..schemas import SessionIn, SessionOut, SessionPage

router = APIRouter(prefix="/sessions", tags=["sessions"])
MAX_SESSIONS_PER_USER = 1000


def _owned(db: Session, user: User, sid: str) -> AnalysisSession:
    # Filter pemilik DI QUERY: pengguna lain mendapat 404 (tidak membocorkan keberadaan sesi).
    s = db.scalar(select(AnalysisSession).where(AnalysisSession.id == sid, AnalysisSession.user_id == user.id))
    if not s:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sesi tidak ditemukan.")
    return s


@router.post("", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def create_session(body: SessionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    count = db.scalar(select(func.count()).select_from(AnalysisSession).where(AnalysisSession.user_id == user.id)) or 0
    if count >= MAX_SESSIONS_PER_USER:
        raise HTTPException(status.HTTP_409_CONFLICT, "Batas jumlah sesi tersimpan tercapai. Hapus sesi lama terlebih dahulu.")
    if body.client_id:  # idempoten: kirim ulang sesi yang sama tidak menggandakan
        dup = db.scalar(select(AnalysisSession).where(AnalysisSession.user_id == user.id, AnalysisSession.client_id == body.client_id))
        if dup:
            return dup
    data = body.model_dump(mode="json")
    s = AnalysisSession(
        user_id=user.id, client_id=body.client_id, source=body.source, is_demo=body.is_demo,
        model_name=body.model_name, model_version=body.model_version, thresholds_version=body.thresholds_version,
        overall=data["overall"], quality=data["quality"], metrics=data["metrics"], inputs=data["inputs"], keypoints=data["keypoints"], view=body.view, coverage=data.get("coverage"), notes=body.notes,
    )
    if body.created_at:
        s.created_at = body.created_at
    db.add(s)
    db.commit()
    return s


@router.get("", response_model=SessionPage)
def list_sessions(limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(current_user), db: Session = Depends(get_db)):
    q = select(AnalysisSession).where(AnalysisSession.user_id == user.id)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    items = db.scalars(q.order_by(AnalysisSession.created_at.desc()).limit(limit).offset(offset)).all()
    return SessionPage(items=items, total=total, limit=limit, offset=offset)


@router.get("/{sid}", response_model=SessionOut)
def get_session(sid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _owned(db, user, sid)


@router.delete("/{sid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(sid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, sid))
    db.commit()


@router.get("/{sid}/report.pdf")
def report(sid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = _owned(db, user, sid)
    return Response(build_pdf(s), media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="ergo-ai-desk-{s.id[:8]}.pdf"', "Cache-Control": "no-store"})
