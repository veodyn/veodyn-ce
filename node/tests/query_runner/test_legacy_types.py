from redash.query_runner import get_query_runner, legacy_types, query_runners, register
from redash.query_runner.legacy_types import (
    NEEDS_MANUAL_MIGRATION,
    PACK_PROVIDED_TYPES,
    TYPE_RENAMES,
)


def test_every_old_type_still_resolves():
    for old, new in TYPE_RENAMES.items():
        assert get_query_runner(old, {}) is not None, old


def test_every_alias_maps_to_the_renamed_runner():
    for old, new in TYPE_RENAMES.items():
        alias = get_query_runner(old, {})
        assert isinstance(alias, type(get_query_runner(new, {})))


def test_every_alias_is_deprecated():
    for old in TYPE_RENAMES:
        alias_class = query_runners[old]
        assert alias_class.deprecated is True, f"{old} alias must be deprecated so it is not offered for new data sources"


def test_lossy_renames_are_absent_from_type_renames():
    assert "riits_gtfsrt" not in TYPE_RENAMES
    assert "riits_geojson" not in TYPE_RENAMES


def test_lossy_renames_are_provided_by_the_pack():
    for old in ("riits_gtfsrt", "riits_geojson"):
        assert old not in NEEDS_MANUAL_MIGRATION, f"{old} no longer needs a manual migration"
        assert old in PACK_PROVIDED_TYPES, f"{old} must be declared pack-provided or the preflight blocks it"
        reason = PACK_PROVIDED_TYPES[old]
        assert "veodyn-pack-riits" in reason
        assert f"veodyn_pack_riits.query_runner.{old}" in reason


def test_needs_manual_migration_is_empty_and_the_mechanism_survives():
    assert NEEDS_MANUAL_MIGRATION == {}


def test_lossy_renames_are_not_aliased():
    assert query_runners.get("riits_gtfsrt") is None
    assert query_runners.get("riits_geojson") is None
    assert get_query_runner("riits_gtfsrt", {}) is None
    assert get_query_runner("riits_geojson", {}) is None


def test_alias_is_not_created_when_target_is_missing_from_the_registry():
    saved_waze = query_runners.pop("waze", None)
    query_runners.pop("riits_waze", None)
    try:
        legacy_types.register_legacy_aliases()
        assert "riits_waze" not in query_runners, (
            "register_legacy_aliases() must not alias a type whose target is absent from the registry"
        )
    finally:
        if saved_waze is not None:
            register(saved_waze)
        legacy_types.register_legacy_aliases()


def test_pack_provided_types_are_reported_not_silently_dropped():
    from redash.query_runner.legacy_types import PACK_PROVIDED_TYPES

    assert "riits_api" in PACK_PROVIDED_TYPES
    assert "veodyn-pack-riits" in PACK_PROVIDED_TYPES["riits_api"]


def test_alias_is_created_when_target_registers_after_legacy_types_is_imported():
    saved_waze = query_runners.pop("waze", None)
    query_runners.pop("riits_waze", None)
    try:
        assert "waze" not in query_runners, "test setup: target must be absent to simulate late registration"

        assert saved_waze is not None, "waze must have been registered by the normal test setup"
        register(saved_waze)

        legacy_types.register_legacy_aliases()

        assert "riits_waze" in query_runners, (
            "a target that registers after legacy_types is imported must still get its alias"
        )
        assert isinstance(get_query_runner("riits_waze", {}), type(get_query_runner("waze", {})))
    finally:
        legacy_types.register_legacy_aliases()
