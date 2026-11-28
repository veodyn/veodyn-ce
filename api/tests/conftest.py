import importlib.util
import os
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from veodyn_api.main import create_app

TEST_DATABASE_URL = os.environ.get(
    "VEODYN_TEST_DATABASE_URL", "postgresql+psycopg://postgres@localhost:15432/veodyn_test"
)

REDASH_TEST_URL = "http://redash.test"


@pytest.fixture(autouse=True)
def _reset_caches() -> Iterator[None]:
    from veodyn_api.settings import get_settings

    get_settings.cache_clear()
    if importlib.util.find_spec("veodyn_api.auth") is not None:
        from veodyn_api.auth import clear_session_cache, get_redash_client

        clear_session_cache()
        get_redash_client.cache_clear()
    from veodyn_api.services.llm import get_llm_client

    get_llm_client.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(), raise_server_exceptions=False)


@pytest.fixture(scope="session")
def engine() -> Engine:
    from tests.fixture_objects import FixtureBase
    from veodyn_api.db import build_engine
    from veodyn_api.models.base import Base

    engine = build_engine(TEST_DATABASE_URL)
    for metadata in (FixtureBase.metadata, Base.metadata):
        metadata.drop_all(engine)
    for metadata in (Base.metadata, FixtureBase.metadata):
        metadata.create_all(engine)
    return engine


def created_tables() -> list[str]:
    from tests.fixture_objects import FixtureBase
    from veodyn_api.models.base import Base

    tables = [*Base.metadata.sorted_tables, *FixtureBase.metadata.sorted_tables]
    return [table.name for table in reversed(tables)]


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    maker = sessionmaker(bind=engine, expire_on_commit=False)
    session = maker()
    yield session
    session.close()
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {', '.join(created_tables())} RESTART IDENTITY CASCADE"))


@pytest.fixture
def api(db: Session, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("VEODYN_REDASH_URL", REDASH_TEST_URL)
    monkeypatch.setenv("VEODYN_REDASH_SERVICE_API_KEY", "service-key")

    from veodyn_api.db import get_db
    from veodyn_api.settings import get_settings

    get_settings.cache_clear()
    app = create_app()

    def _override_db() -> Iterator[Session]:
        yield db

    app.dependency_overrides[get_db] = _override_db
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def fixture_kind() -> Iterator[str]:
    from tests.fixture_objects import registered_fixture_kinds

    with registered_fixture_kinds() as (primary, _second):
        yield primary.kind


def session_payload(
    *,
    user_id: int = 7,
    name: str = "Jane Analyst",
    email: str = "jane@example.org",
    permissions: list[str] | None = None,
    org_slug: str = "default",
) -> dict[str, Any]:
    return {
        "user": {
            "id": user_id,
            "name": name,
            "email": email,
            "groups": [1],
            "permissions": permissions if permissions is not None else ["create_query", "execute_query"],
        },
        "org_slug": org_slug,
    }


ALEMBIC_TEST_DATABASE = "veodyn_migration_test"
"""A database of its own for a migration test that needs real rows, separate
from `CHAIN_DATABASE` in tests/test_migration_upgrade.py so the two cannot
collide when run in parallel."""


def _engine_at(monkeypatch: pytest.MonkeyPatch, revision: str) -> Iterator[Engine]:
    from alembic import command
    from sqlalchemy.engine import make_url

    from tests.migration_chains import ce_config
    from veodyn_api.settings import get_settings

    admin = make_url(TEST_DATABASE_URL).set(database="postgres")
    url = make_url(TEST_DATABASE_URL).set(database=ALEMBIC_TEST_DATABASE)
    admin_engine = create_engine(admin, isolation_level="AUTOCOMMIT")

    def recreate() -> None:
        with admin_engine.connect() as connection:
            connection.execute(text(f'DROP DATABASE IF EXISTS "{ALEMBIC_TEST_DATABASE}" WITH (FORCE)'))

    recreate()
    with admin_engine.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{ALEMBIC_TEST_DATABASE}"'))

    monkeypatch.setenv("VEODYN_DATABASE_URL", url.render_as_string(hide_password=False))
    get_settings.cache_clear()
    command.upgrade(ce_config(), revision)

    engine = create_engine(url)
    yield engine
    engine.dispose()
    recreate()
    admin_engine.dispose()


@pytest.fixture
def alembic_engine_at_0014(monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    yield from _engine_at(monkeypatch, "0014")


@pytest.fixture
def alembic_engine_at_0018(monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    yield from _engine_at(monkeypatch, "0018")


@pytest.fixture
def alembic_engine_at_0019(monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    yield from _engine_at(monkeypatch, "0019")


@pytest.fixture
def alembic_engine_at_0020(monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    yield from _engine_at(monkeypatch, "0020")


def upgrade_to(engine: Engine, target: str) -> None:
    from alembic import command

    from tests.migration_chains import ce_config

    command.upgrade(ce_config(), target)


TEST_REDIS_URL = os.environ.get("VEODYN_TEST_REDIS_URL", "redis://localhost:16379/15")


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
def redis_url(monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    import redis

    client = redis.Redis.from_url(TEST_REDIS_URL)
    client.flushdb()
    monkeypatch.setenv("VEODYN_REDIS_URL", TEST_REDIS_URL)
    from veodyn_api.services.chat.bus import get_redis

    get_redis.cache_clear()
    yield TEST_REDIS_URL
    get_redis.cache_clear()
    client.flushdb()
    client.close()
