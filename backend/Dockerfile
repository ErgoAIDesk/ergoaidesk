# Catatan: berkas ini belum diuji di lingkungan pengembangan awal. Bangun dari ROOT proyek: docker build -f backend/Dockerfile -t ergo-ai-desk .
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ENV=production WEB_DIR=/srv/web
WORKDIR /srv/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY web /srv/web
RUN useradd -r -u 10001 ergo && chown -R ergo /srv
USER ergo
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
