from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .db import get_db
from .models import User
from .security import decode_token

bearer = HTTPBearer(auto_error=False)


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    unauth = HTTPException(status.HTTP_401_UNAUTHORIZED, "Sesi tidak valid atau berakhir. Silakan masuk kembali.", headers={"WWW-Authenticate": "Bearer"})
    if not cred or cred.scheme.lower() != "bearer":
        raise unauth
    uid = decode_token(cred.credentials)
    user = db.get(User, uid) if uid else None
    if not user:
        raise unauth
    return user
