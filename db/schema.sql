-- Skema PostgreSQL Ergo AI Desk. Setara dengan backend/app/models.py (yang membuatnya otomatis lewat create_all).
-- Untuk produksi, kelola perubahan skema dengan migrasi (mis. Alembic). TIDAK ada kolom gambar/video.
CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(36)  PRIMARY KEY,
  email         VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(300) NOT NULL,            -- scrypt$N$r$p$salt$hash
  language      VARCHAR(5)   NOT NULL DEFAULT 'id',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS analysis_sessions (
  id                 VARCHAR(36) PRIMARY KEY,
  user_id            VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id          VARCHAR(64),                  -- id dari klien untuk idempotensi
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  uploaded_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  source             VARCHAR(10) NOT NULL CHECK (source IN ('camera','upload','demo')),
  is_demo            BOOLEAN     NOT NULL DEFAULT FALSE,
  model_name         VARCHAR(80) NOT NULL,
  model_version      VARCHAR(80) NOT NULL,
  thresholds_version VARCHAR(40) NOT NULL,
  overall            JSONB NOT NULL,               -- {sesuai, perlu_diperhatikan, belum_dapat_dinilai, text}
  quality            JSONB NOT NULL,               -- indikator kualitas saat pengambilan
  metrics            JSONB NOT NULL,               -- daftar metrik: nilai, status, basis, keyakinan, alasan
  inputs             JSONB NOT NULL,               -- isian manual pengguna
  keypoints          JSONB NOT NULL,               -- titik kerangka ternormalisasi (bukan foto)
  view               VARCHAR(10) NOT NULL DEFAULT 'lateral',  -- lateral | superior
  coverage           JSONB,                        -- peta keterlihatan bagian tubuh + alasan (bukan foto)
  notes              TEXT
);
CREATE INDEX IF NOT EXISTS ix_sessions_user_created ON analysis_sessions (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS ux_sessions_user_client ON analysis_sessions (user_id, client_id) WHERE client_id IS NOT NULL;

-- Basis data lama (sebelum fitur tampak atas): kolom ditambahkan otomatis oleh aplikasi saat start,
-- atau jalankan manual:
--   ALTER TABLE analysis_sessions ADD COLUMN IF NOT EXISTS view VARCHAR(10) NOT NULL DEFAULT 'lateral';
--   ALTER TABLE analysis_sessions ADD COLUMN IF NOT EXISTS coverage JSONB;
