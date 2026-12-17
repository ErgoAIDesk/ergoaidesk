# API v1

Dokumentasi interaktif: `/api/docs` (OpenAPI di `/api/openapi.json`). Semua jalur di bawah `/api/v1`. Autentikasi: `Authorization: Bearer <token>`.

| Metode & jalur | Auth | Keterangan |
|---|---|---|
| `GET /health` | – | status |
| `POST /auth/register` `{email, password≥10}` | – | 201 `{access_token, token_type}`; 409 bila email sudah ada; 422 bila sandi lemah |
| `POST /auth/login` `{email, password}` | – | 200 token; 401 generik; 429 setelah terlalu banyak gagal |
| `GET /me` · `PATCH /me {language}` | ✔ | profil + jumlah sesi |
| `DELETE /me {password}` | ✔ | 204; hapus akun **dan seluruh sesi**; 403 bila sandi salah |
| `POST /sessions` | ✔ | 201 `SessionOut`; idempoten per `client_id` |
| `GET /sessions?limit&offset` | ✔ | `{items,total,limit,offset}`, terbaru dahulu |
| `GET /sessions/{id}` | ✔ | milik sendiri saja; selain itu 404 |
| `DELETE /sessions/{id}` | ✔ | 204 |
| `GET /sessions/{id}/report.pdf` | ✔ | PDF (tanpa foto) |

`SessionIn` menambahkan `view` (`lateral`|`superior`, default `lateral`) dan `coverage` opsional `{view, summary, cells[{part,side,label,state,reason,affects}], notApplicable[]}` (maks 24 sel). Klien lama tanpa kedua field tetap diterima. Kolom baru ditambahkan otomatis ke basis data lama saat aplikasi start.

`SessionIn` (ringkas): `source (camera|upload|demo)`, `is_demo`, `created_at`, `model_name`, `model_version`, `thresholds_version`,
`overall{sesuai,perlu_diperhatikan,belum_dapat_dinilai,text}`, `quality[]`, `metrics[{id,label,unit,value|null,status,basis,confidence,range,reason,recommendation}]`,
`inputs{distance_cm,monitor_height,back_contact,foot_support}`, `keypoints[{i,x,y,v}]` (≤40). **Tidak ada field gambar.**

Kesalahan: `{"detail": "..."}` (422: daftar galat validasi). 413 bila badan >128 KB. 500 tidak membocorkan detail.
