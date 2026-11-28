from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from alembic.script.base import Script
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url

from migrations.ownership import CE_TABLES
from tests.conftest import TEST_DATABASE_URL
from tests.migration_chains import (
    CE_VERSION_TABLE,
    ce_config,
)
from tests.migration_revisions import CE_HEAD, CE_PREVIOUS

HEAD_OBJECT = ("ai_chat_thread", "subject")
HEAD_OBJECT_DROP = ("ALTER TABLE ai_chat_thread DROP COLUMN subject",)

BEFORE_IRREVERSIBLE = "0016"
IRREVERSIBLE_OBJECT = ("publish_attempt", "source_version")

CHAIN_DATABASE = "veodyn_migration_chain"
"""Its own database, named rather than randomised so a crashed run leaves one
stale database behind instead of one per run."""


@pytest.fixture
def fresh_url(monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    from veodyn_api.settings import get_settings

    admin = make_url(TEST_DATABASE_URL).set(database="postgres")
    url = make_url(TEST_DATABASE_URL).set(database=CHAIN_DATABASE)
    engine = create_engine(admin, isolation_level="AUTOCOMMIT")

    def recreate() -> None:
        with engine.connect() as connection:
            connection.execute(text(f'DROP DATABASE IF EXISTS "{CHAIN_DATABASE}" WITH (FORCE)'))

    recreate()
    with engine.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{CHAIN_DATABASE}"'))

    rendered = url.render_as_string(hide_password=False)
    monkeypatch.setenv("VEODYN_DATABASE_URL", rendered)
    get_settings.cache_clear()
    yield rendered
    recreate()
    engine.dispose()


def tables_in(url: str) -> set[str]:
    engine = create_engine(url)
    try:
        return set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def columns_in(url: str) -> set[tuple[str, str]]:
    engine = create_engine(url)
    try:
        inspector = inspect(engine)
        return {
            (table, column["name"]) for table in inspector.get_table_names() for column in inspector.get_columns(table)
        }
    finally:
        engine.dispose()


def seed_like_prod(url: str, stamp: str = CE_HEAD) -> None:
    from veodyn_api.models.base import Base

    engine = create_engine(url)
    try:
        Base.metadata.create_all(engine)
    finally:
        engine.dispose()
    command.stamp(ce_config(), stamp, purge=True)


def run_upgrade_recording_bodies(config: Config, target: str = "head") -> list[str]:
    ran: list[str] = []
    original = Script.__init__

    def recording(self: Script, module: object, rev_id: str, path: str) -> None:
        original(self, module, rev_id, path)  # type: ignore[arg-type]
        upgrade = module.upgrade  # type: ignore[attr-defined]

        def recorded(*args: object, **kwargs: object) -> object:
            ran.append(rev_id)
            return upgrade(*args, **kwargs)

        module.upgrade = recorded  # type: ignore[attr-defined]

    Script.__init__ = recording  # type: ignore[method-assign, assignment]
    try:
        command.upgrade(config, target)
    finally:
        Script.__init__ = original  # type: ignore[method-assign]
    return ran


def test_a_fresh_community_database_gets_exactly_the_community_tables(fresh_url: str) -> None:
    command.upgrade(ce_config(), "head")

    assert tables_in(fresh_url) - {CE_VERSION_TABLE} == set(CE_TABLES)


def test_a_database_already_at_head_runs_no_revision_body(fresh_url: str) -> None:
    seed_like_prod(fresh_url)
    before = columns_in(fresh_url)

    ran = run_upgrade_recording_bodies(ce_config())

    assert ran == [], f"an upgrade of a database at head executed {ran}"
    assert columns_in(fresh_url) == before


def test_the_body_recorder_records(fresh_url: str) -> None:
    seed_like_prod(fresh_url, stamp=CE_PREVIOUS)
    engine = create_engine(fresh_url)
    with engine.begin() as connection:
        for statement in HEAD_OBJECT_DROP:
            connection.execute(text(statement))
    engine.dispose()

    assert run_upgrade_recording_bodies(ce_config()) == [CE_HEAD]
    assert HEAD_OBJECT in columns_in(fresh_url)


QUERYLESS_ATTEMPT = (
    "INSERT INTO publish_attempt "
    "(org_slug, slug, attempt_id, binding_revision, query_result_id, source_version, decision, reason) "
    "VALUES ('acme', 'alerts', 1, 1, NULL, 12, 'failed', 'the source is unreadable')"
)
"""One row 0017 allows and 0016 has nowhere to put.

`query_result_id` is nullable only from 0017 onward, so a feed rebuilt from
something other than a query leaves attempts the downgrade cannot narrow back."""


def test_downgrading_past_the_queryless_revision_reverses_a_database_holding_nothing_queryless(
    fresh_url: str,
) -> None:
    command.upgrade(ce_config(), "head")

    command.downgrade(ce_config(), BEFORE_IRREVERSIBLE)

    assert IRREVERSIBLE_OBJECT not in columns_in(fresh_url)


def test_downgrading_past_the_queryless_revision_names_the_rows_it_cannot_represent(fresh_url: str) -> None:
    command.upgrade(ce_config(), "head")
    engine = create_engine(fresh_url)
    with engine.begin() as connection:
        connection.execute(text(QUERYLESS_ATTEMPT))
    engine.dispose()

    with pytest.raises(RuntimeError, match="publish_attempt row"):
        command.downgrade(ce_config(), BEFORE_IRREVERSIBLE)

    assert IRREVERSIBLE_OBJECT in columns_in(fresh_url)
