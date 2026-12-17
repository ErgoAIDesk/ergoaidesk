from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import AnalysisSession, User
from ..schemas import Credentials, DeleteAccountIn, MeOut, MePatch, RegisterIn, TokenOut
from ..security import burn_time, create_token, hash_password, limiter, verify_password

router = APIRouter(tags=["auth"])


@router.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    user = User(email=email, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email ini sudah terdaftar. Silakan masuk.")
    return TokenOut(access_token=create_token(user.id))


@router.post("/auth/login", response_model=TokenOut)
def login(body: Credentials, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower()
    key = f"{request.client.host if request.client else '?'}|{email}"
    if limiter.blocked(key):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.")
    user = db.scalar(select(User).where(User.email == email))
    ok = verify_password(body.password, user.password_hash) if user else (burn_time() or False)
    if not user or not ok:
        limiter.fail(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email atau kata sandi salah.")
    limiter.reset(key)
    return TokenOut(access_token=create_token(user.id))


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    n = db.scalar(select(func.count()).select_from(AnalysisSession).where(AnalysisSession.user_id == user.id)) or 0
    return MeOut(id=user.id, email=user.email, language=user.language, created_at=user.created_at, session_count=n)


@router.patch("/me", response_model=MeOut)
def patch_me(body: MePatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.language:
        user.language = body.language
        db.add(user)
        db.commit()
    return me(user, db)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(body: DeleteAccountIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Hapus akun dan SELURUH sesi terkait (permanen). Butuh kata sandi sebagai konfirmasi."""
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Kata sandi salah. Akun tidak dihapus.")
    db.query(AnalysisSession).filter(AnalysisSession.user_id == user.id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()
