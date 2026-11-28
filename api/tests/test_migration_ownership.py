from collections.abc import Iterator
from contextlib import contextmanager

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, Table, inspect, text
from sqlalchemy.engine.reflection import Inspector

from migrations.ownership import CE_TABLES
from tests.migration_chains import (
    CE_VERSION_TABLE,
    EE_VERSION_TABLE,
    ce_config,
    named_in,
    upgrade_operations,
)


@contextmanager
def stray_column(engine: Engine, table: str) -> Iterator[None]:
    with engine.begin() as connection:
        connection.execute(text(f"ALTER TABLE {table} ADD COLUMN stray_control TEXT"))
    try:
        yield
    finally:
        with engine.begin() as connection:
            connection.execute(text(f"ALTER TABLE {table} DROP COLUMN stray_control"))


@pytest.fixture
def composed(engine: Engine, monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    from veodyn_api.settings import get_settings

    monkeypatch.setenv("VEODYN_DATABASE_URL", engine.url.render_as_string(hide_password=False))
    get_settings.cache_clear()

    def drop_version_tables() -> None:
        with engine.begin() as connection:
            connection.execute(text(f"DROP TABLE IF EXISTS {CE_VERSION_TABLE}"))
            connection.execute(text(f"DROP TABLE IF EXISTS {EE_VERSION_TABLE}"))

    drop_version_tables()
    command.stamp(ce_config(), "head")
    with engine.begin() as connection:
        connection.execute(text(f"CREATE TABLE {EE_VERSION_TABLE} (version_num VARCHAR(32) NOT NULL PRIMARY KEY)"))
    yield engine
    drop_version_tables()


def test_the_database_carries_the_community_chain_and_the_other_version_table(composed: Engine) -> None:
    present = set(inspect(composed).get_table_names())
    assert CE_TABLES | {CE_VERSION_TABLE, EE_VERSION_TABLE} <= present


def test_the_community_chain_proposes_nothing(composed: Engine) -> None:
    assert upgrade_operations(ce_config()) == []


def test_the_community_chain_does_not_propose_dropping_the_enterprise_version_table(composed: Engine) -> None:
    assert not [diff for diff in upgrade_operations(ce_config()) if EE_VERSION_TABLE in named_in(diff)]


def test_the_community_chain_still_notices_a_change_to_a_table_it_owns(composed: Engine) -> None:
    with stray_column(composed, "favorite"):
        diffs = upgrade_operations(ce_config())

    assert [diff[0] for diff in diffs] == ["remove_column"]
    assert "favorite" in named_in(diffs[0])


def tables_read_out_of_the_database(config: Config, monkeypatch: pytest.MonkeyPatch) -> set[str]:
    reflected: set[str] = set()
    reflect_table = Inspector.reflect_table

    def recording(inspector: Inspector, table: Table, *args: object, **kwargs: object) -> None:
        reflected.add(table.name)
        reflect_table(inspector, table, *args, **kwargs)  # type: ignore[arg-type]

    monkeypatch.setattr(Inspector, "reflect_table", recording)
    upgrade_operations(config)
    return reflected


def test_the_community_chain_does_not_read_the_other_chain_out_of_the_database(
    composed: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert tables_read_out_of_the_database(ce_config(), monkeypatch) == set(CE_TABLES)
