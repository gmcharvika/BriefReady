FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY frontend/package*.json frontend/
RUN npm --prefix frontend ci
COPY reports/model_evaluation.json reports/
COPY examples/library.briefready.json examples/hackhub.briefready.json examples/
COPY frontend/ frontend/
RUN npm --prefix frontend run build

FROM python:3.13-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements-runtime.txt .
RUN pip install --no-cache-dir -r requirements-runtime.txt
COPY src/ src/
COPY api/ api/
COPY models/ models/
COPY --from=web /app/frontend/dist frontend/dist
ENV SERVE_FRONTEND=1 PYTHONDONTWRITEBYTECODE=1
USER 10001
CMD ["sh", "-c", "exec uvicorn api.backend:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1 --no-access-log"]
