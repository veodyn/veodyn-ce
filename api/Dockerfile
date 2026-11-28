FROM python:3.11-slim

COPY --from=ghcr.io/astral-sh/uv:0.5.11 /uv /usr/local/bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

ARG HELP_INDEX=veodyn_api/services/chat/help_index.json
COPY veodyn_api ./veodyn_api
COPY ${HELP_INDEX} ./veodyn_api/services/chat/help_index.json
COPY migrations ./migrations
COPY alembic.ini ./
RUN uv sync --frozen --no-dev

EXPOSE 8000

CMD ["uv", "run", "--no-dev", "uvicorn", "veodyn_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
