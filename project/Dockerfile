# One image: the React dashboard is built, then served by the Kavach API.
FROM node:24-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml README.md requirements.lock ./
COPY kavach kavach
COPY server server
COPY demo demo
COPY evals evals
COPY policy.yaml .
RUN pip install --no-cache-dir -r requirements.lock && pip install --no-cache-dir --no-deps .
COPY --from=web /web/dist frontend/dist
ENV HOST=0.0.0.0 PORT=8765 KAVACH_DATA=/data PYTHONIOENCODING=utf-8
EXPOSE 8765
CMD ["python", "-m", "server.app"]
