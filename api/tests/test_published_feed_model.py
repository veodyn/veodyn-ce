import json
from collections.abc import Iterator

import pytest
from alembic import command
from sqlalchemy import Engine, create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import TextClause

from tests.conftest import TEST_DATABASE_URL
from tests.migration_chains import ce_config
from veodyn_api.models.published_feed import PublishedFeed

COLUMNS: dict[str, bool] = {
    "org_slug": False,
    "slug": False,
    "revision": False,
    "query_id": True,
    "standard": False,
    "version": False,
    "entity": False,
    "static_gtfs_ref": True,
    "system_info": True,
    "source_column": True,
    "column_map": False,
    "on_error": False,
    "last_good_max_age_seconds": True,
    "retire_on_failure": False,
    "visibility": False,
    "created_by_user_id": False,
    "updated_at": False,
}
"""Column name -> whether it is nullable, written out rather than derived.

Derived from the model it would be comparing the model to itself, and derived
from the migration it would be comparing the migration to itself. Spelled out,
it is a third statement both have to match, so a column dropped from both still
fails here.
"""

CONSTRAINTS = frozenset(
    {
        "ck_published_feed_cap_matches_mode",
        "ck_published_feed_on_error",
        "ck_published_feed_visibility",
        "ck_published_feed_static_ref_matches_standard",
        "ck_published_feed_system_info_matches_standard",
    }
)


def _binding(**overrides):
    fields = {
        "org_slug": "acme",
        "slug": "vehicles",
        "revision": 1,
        "query_id": 42,
        "standard": "gtfs-rt",
        "version": "2.0",
        "entity": "vehicle_positions",
        "static_gtfs_ref": "https://example.org/gtfs.zip",
        "source_column": None,
        "column_map": {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"},
        "on_error": "block",
        "last_good_max_age_seconds": None,
        "visibility": "private",
        "created_by_user_id": 7,
    }
    fields.update(overrides)
    return PublishedFeed(**fields)


def _raw_row(**overrides: object) -> tuple[TextClause, dict[str, object]]:
    row: dict[str, object] = {
        "org_slug": "acme",
        "slug": "vehicles",
        "query_id": 42,
        "standard": "gtfs-rt",
        "version": "2.0",
        "entity": "vehicle_positions",
        "static_gtfs_ref": "https://example.org/gtfs.zip",
        "column_map": json.dumps({"vehicle_id": "bus"}),
        "created_by_user_id": 7,
    }
    row.update(overrides)
    columns = ", ".join(row)
    values = ", ".join(f"CAST(:{name} AS JSONB)" if name == "column_map" else f":{name}" for name in row)
    return text(f"INSERT INTO published_feed ({columns}) VALUES ({values})"), row


DEFAULTED = text("SELECT revision, on_error, visibility FROM published_feed")


def test_binding_round_trips_its_column_map(db):
    db.add(_binding())
    db.commit()

    stored = db.get(PublishedFeed, ("acme", "vehicles"))
    assert stored.column_map == {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"}
    assert stored.on_error == "block"


def test_same_slug_in_two_orgs_is_two_rows(db):
    db.add(_binding())
    db.add(_binding(org_slug="other"))
    db.commit()

    assert db.get(PublishedFeed, ("acme", "vehicles")).query_id == 42
    assert db.get(PublishedFeed, ("other", "vehicles")).query_id == 42


def test_last_good_requires_a_cap(db):
    db.add(_binding(on_error="last_good", last_good_max_age_seconds=None))
    with pytest.raises(IntegrityError):
        db.commit()


def test_block_may_not_carry_a_cap(db):
    db.add(_binding(on_error="block", last_good_max_age_seconds=60))
    with pytest.raises(IntegrityError):
        db.commit()


def test_a_capped_last_good_is_accepted(db):
    db.add(_binding(on_error="last_good", last_good_max_age_seconds=300))
    db.commit()

    stored = db.get(PublishedFeed, ("acme", "vehicles"))
    assert stored.on_error == "last_good"
    assert stored.last_good_max_age_seconds == 300


def test_the_schema_the_model_builds_fills_in_the_three_defaults(db: Session) -> None:
    db.execute(*_raw_row())
    db.commit()

    assert db.execute(DEFAULTED).one() == (1, "block", "private")


@pytest.fixture(scope="module")
def migrated_engine() -> Iterator[Engine]:
    from veodyn_api.settings import get_settings

    database = "veodyn_published_feed_chain"
    admin = create_engine(make_url(TEST_DATABASE_URL).set(database="postgres"), isolation_level="AUTOCOMMIT")
    url = make_url(TEST_DATABASE_URL).set(database=database).render_as_string(hide_password=False)

    def drop() -> None:
        with admin.connect() as connection:
            connection.execute(text(f'DROP DATABASE IF EXISTS "{database}" WITH (FORCE)'))

    drop()
    with admin.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{database}"'))

    patch = pytest.MonkeyPatch()
    patch.setenv("VEODYN_DATABASE_URL", url)
    get_settings.cache_clear()
    try:
        command.upgrade(ce_config(), "head")
    finally:
        patch.undo()
        get_settings.cache_clear()

    engine = create_engine(url)
    try:
        yield engine
    finally:
        engine.dispose()
        drop()
        admin.dispose()


def test_the_migration_builds_the_columns_the_model_declares(migrated_engine: Engine) -> None:
    inspector = inspect(migrated_engine)
    migrated = {column["name"]: bool(column["nullable"]) for column in inspector.get_columns("published_feed")}
    declared = {column.name: column.nullable for column in PublishedFeed.__table__.columns}

    assert migrated == COLUMNS
    assert declared == COLUMNS
    assert inspector.get_pk_constraint("published_feed")["constrained_columns"] == ["org_slug", "slug"]


def test_the_migrated_table_fills_in_the_three_defaults(migrated_engine: Engine) -> None:
    with migrated_engine.connect() as connection:
        connection.execute(*_raw_row())

        assert connection.execute(DEFAULTED).one() == (1, "block", "private")


def test_the_migrated_table_carries_the_models_check_constraints(migrated_engine: Engine) -> None:
    migrated = {constraint["name"] for constraint in inspect(migrated_engine).get_check_constraints("published_feed")}
    declared = {constraint.name for constraint in PublishedFeed.__table__.constraints} - {None}

    assert migrated == set(CONSTRAINTS)
    assert CONSTRAINTS <= declared


@pytest.mark.parametrize(
    ("constraint", "row"),
    [
        ("ck_published_feed_cap_matches_mode", {"on_error": "last_good", "last_good_max_age_seconds": None}),
        ("ck_published_feed_cap_matches_mode", {"on_error": "block", "last_good_max_age_seconds": 60}),
        ("ck_published_feed_on_error", {"on_error": "warn"}),
        ("ck_published_feed_visibility", {"visibility": "unlisted"}),
    ],
)
def test_the_migrated_table_refuses_the_row_each_constraint_names(
    migrated_engine: Engine, constraint: str, row: dict[str, object]
) -> None:
    with migrated_engine.connect() as connection:
        with pytest.raises(IntegrityError) as refused:
            connection.execute(*_raw_row(**row))

    assert constraint in str(refused.value)


def test_the_migrated_table_accepts_what_the_constraints_permit(migrated_engine: Engine) -> None:
    with migrated_engine.connect() as connection:
        connection.execute(*_raw_row(on_error="last_good", last_good_max_age_seconds=300, visibility="public"))

        stored = connection.execute(
            text("SELECT on_error, last_good_max_age_seconds, visibility FROM published_feed")
        ).one()

    assert stored == ("last_good", 300, "public")


def test_the_migrated_publish_attempt_carries_its_artifact_checks(migrated_engine: Engine) -> None:
    inspector = inspect(migrated_engine)
    names = {constraint["name"] for constraint in inspector.get_check_constraints("publish_attempt")}
    columns = {column["name"]: bool(column["nullable"]) for column in inspector.get_columns("publish_attempt")}

    assert names == {
        "ck_publish_attempt_decision",
        "ck_publish_attempt_artifact_matches_decision",
        "ck_publish_attempt_one_artifact_kind",
    }
    assert columns["feed_files"] is True
