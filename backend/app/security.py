"""Hash kata sandi (scrypt, pustaka standar) dan token JWT. Tanpa rahasia hard-coded."""
import base64
import hashlib
import hmac
import os
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt

from .config import get_settings

_N, _R, _P = 2**14, 8, 1


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    b64 = lambda b: base64.b64encode(b).decode()
    return f"scrypt${_N}${_R}${_P}${b64(salt)}${b64(dk)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, dk = stored.split("$")
        if scheme != "scrypt":
            return False
        calc = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(calc, base64.b64decode(dk))
    except Exception:
        return False


# hash tiruan agar waktu respons login tidak membocorkan keberadaan email
_DUMMY = hash_password("tidak-dipakai-sebagai-kata-sandi")


def burn_time() -> None:
    verify_password("x", _DUMMY)


def create_token(user_id: str) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    return jwt.encode({"sub": user_id, "iat": now, "exp": now + timedelta(minutes=s.access_token_minutes)}, s.jwt_secret, algorithm="HS256")


def decode_token(token: str) -> str | None:
    try:
        data = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]})
        return str(data["sub"])
    except jwt.PyJWTError:
        return None


class LoginLimiter:
    """Pembatas percobaan login gagal per (alamat, email) dalam memori. Untuk multi-instance gunakan Redis/WAF."""

    def __init__(self) -> None:
        self.fails: dict[str, deque] = defaultdict(deque)

    def _prune(self, key: str, window: int) -> deque:
        q, now = self.fails[key], time.monotonic()
        while q and now - q[0] > window:
            q.popleft()
        return q

    def blocked(self, key: str) -> bool:
        s = get_settings()
        return len(self._prune(key, s.login_window_seconds)) >= s.login_max_failures

    def fail(self, key: str) -> None:
        self.fails[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        self.fails.pop(key, None)


limiter = LoginLimiter()
