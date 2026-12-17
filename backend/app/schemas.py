"""Skema validasi masukan/keluaran. Batas ukuran ketat agar penyimpanan tidak dapat disalahgunakan."""
import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Status = Literal["sesuai", "perlu_diperhatikan", "belum_dapat_dinilai"]
Basis = Literal["terdeteksi", "perkiraan", "dilaporkan", "tidak_dapat_dinilai"]


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)

    @field_validator("password")
    @classmethod
    def not_trivial(cls, v: str) -> str:
        if v.strip() != v or len(set(v)) < 4:
            raise ValueError("Kata sandi terlalu sederhana.")
        return v


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(BaseModel):
    id: str
    email: str
    language: str
    created_at: datetime
    session_count: int = 0


class MePatch(BaseModel):
    language: Literal["id", "en"] | None = None


class DeleteAccountIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class MetricIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(pattern=r"^[a-z_]{1,32}$")
    label: str = Field(max_length=120)
    unit: str | None = Field(default="", max_length=8)
    value: float | str | None = None
    status: Status
    basis: Basis
    confidence: float | None = Field(default=None, ge=0, le=1)
    range: list[float] | None = Field(default=None, max_length=2)
    reason: str = Field(default="", max_length=600)
    recommendation: str | None = Field(default=None, max_length=600)

    @field_validator("value")
    @classmethod
    def short_str(cls, v):
        if isinstance(v, str) and len(v) > 60:
            raise ValueError("Nilai teks terlalu panjang.")
        return v


class OverallIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    sesuai: int = Field(ge=0, le=50)
    perlu_diperhatikan: int = Field(ge=0, le=50)
    belum_dapat_dinilai: int = Field(ge=0, le=50)
    text: str = Field(default="", max_length=400)


class QualityIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(max_length=20)
    state: str = Field(max_length=10)
    text: str = Field(default="", max_length=300)


class InputsIn(BaseModel):
    """Isian manual pengguna. Nilai kosong ("") diperlakukan sebagai tidak diisi."""
    model_config = ConfigDict(extra="ignore")
    distance_cm: float | str | None = None
    monitor_height: Literal["", "sejajar", "terlalu_rendah", "terlalu_tinggi"] | None = ""
    back_contact: Literal["", "ya", "tidak"] | None = ""
    foot_support: Literal["", "lantai", "footrest", "menggantung"] | None = ""

    @field_validator("distance_cm")
    @classmethod
    def dist(cls, v):
        if v in (None, ""):
            return None
        try:
            f = float(v)
        except (TypeError, ValueError):
            raise ValueError("Jarak harus berupa angka.")
        if not 10 <= f <= 300:
            raise ValueError("Jarak di luar rentang 10–300 cm.")
        return f


class KeypointIn(BaseModel):
    i: int = Field(ge=0, le=32)
    x: float = Field(ge=-1, le=2)
    y: float = Field(ge=-1, le=2)
    v: float = Field(ge=0, le=1)


class CoverageCellIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    part: str = Field(max_length=16, pattern=r"^[a-z_]+$")
    side: Literal["left", "right"] | None = None
    label: str = Field(max_length=80)
    state: Literal["ok", "partial", "none", "skip"]
    reason: str = Field(default="", max_length=400)
    affects: list[str] = Field(default_factory=list, max_length=12)


class CoverageNAIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    label: str = Field(max_length=200)
    reason: str = Field(max_length=400)


class CoverageIn(BaseModel):
    """Peta keterlihatan bagian tubuh: apa yang terlihat/tidak dan alasannya. Tanpa gambar."""
    model_config = ConfigDict(extra="ignore")
    view: Literal["lateral", "superior"] = "lateral"
    summary: dict = Field(default_factory=dict)
    cells: list[CoverageCellIn] = Field(default_factory=list, max_length=24)
    notApplicable: list[CoverageNAIn] = Field(default_factory=list, max_length=8)

    @field_validator("summary")
    @classmethod
    def small_summary(cls, v):
        if len(v) > 8 or any((not isinstance(x, int)) or x < 0 or x > 100 for x in v.values()):
            raise ValueError("Ringkasan cakupan tidak valid.")
        return v


class SessionIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    client_id: str | None = Field(default=None, max_length=64, pattern=r"^[\w-]*$")
    source: Literal["camera", "upload", "demo"]
    is_demo: bool = False
    created_at: datetime | None = None
    model_name: str = Field(max_length=80)
    model_version: str = Field(max_length=80)
    thresholds_version: str = Field(max_length=40)
    overall: OverallIn
    quality: list[QualityIn] = Field(default_factory=list, max_length=12)
    metrics: list[MetricIn] = Field(max_length=30)
    inputs: InputsIn = Field(default_factory=InputsIn)
    keypoints: list[KeypointIn] = Field(default_factory=list, max_length=40)
    view: Literal["lateral", "superior"] = "lateral"
    coverage: CoverageIn | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("metrics")
    @classmethod
    def unique_ids(cls, v):
        ids = [m.id for m in v]
        if len(ids) != len(set(ids)):
            raise ValueError("ID metrik duplikat.")
        return v


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    client_id: str | None
    created_at: datetime
    uploaded_at: datetime
    source: str
    is_demo: bool
    model_name: str
    model_version: str
    thresholds_version: str
    overall: dict
    quality: list
    metrics: list
    inputs: dict
    keypoints: list
    view: str = "lateral"
    coverage: dict | None = None
    notes: str | None = None


class SessionPage(BaseModel):
    items: list[SessionOut]
    total: int
    limit: int
    offset: int
