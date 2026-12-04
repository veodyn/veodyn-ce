# CLAUDE.md (api)

The FastAPI sidecar. Repo-wide rules live in the root `../CLAUDE.md`; both
files load when you work here. `README.md` in this directory covers what the
service owns, the extension seam and how to run it, and is not restated here.

## Layout

- **`veodyn_api/routers/`** one module per path prefix. A community router is
  added to the list in `routers/__init__.py`, which hands each to
  `registry.register_router`; `main.py` mounts whatever the registry holds. A
  pack registers its routers the same way from its own module.
- **`veodyn_api/services/`** the logic behind the routers, grouped by prefix
  (`catalog`, `captures`, `published_feed_*`, `connector_*`, `ai_*`).
  `services/chat/` is the data chat: the runner, its tools and the help index.
- **`veodyn_api/schemas/`** pydantic request and response models. A change here
  changes `openapi.json`.
- **`veodyn_api/settings.py`** every env var, under one prefix. Read settings
  from there, never from `os.environ`.
- **`migrations/`** the community Alembic chain.
- **`tests/`** pytest. Shared stubs and harnesses sit beside the tests as
  `*_stubs.py` and `*_harness.py` modules.

## Before committing

The `veodyn-api` CI job runs all of these, and formatting alone fails it:

```sh
uv run ruff check .
uv run ruff format .
uv run mypy veodyn_api
uv run pytest
uv run python -m veodyn_api.openapi > /tmp/openapi.json && diff -u openapi.json /tmp/openapi.json
uv run python -m veodyn_api.services.chat.help_index check ../docs/docs
```

- `mypy` runs in strict mode.
- The tests need Postgres and Redis. They default to `localhost:15432` and
  `localhost:16379`, and `VEODYN_TEST_DATABASE_URL` and `VEODYN_TEST_REDIS_URL`
  override them.
- After changing a response model, run `pnpm gen:api-types` from `../app/`.
  It regenerates `openapi.json` here and the frontend types from it.
- After changing a page under `../docs/docs`, rebuild the help index with
  `uv run python -m veodyn_api.services.chat.help_index build ../docs/docs`.
  It is capped at 64,000 bytes.

## Conventions

- Line length is 119 (`pyproject.toml`).
- Identity comes from node on every request; this service stores no users.
- Nothing in `veodyn_api` imports enterprise code. `tests/test_ce_has_no_ee_code.py`
  enforces it, so a feature a pack contributes registers through
  `VEODYN_EXTRA_MODULES` rather than being imported from here.
