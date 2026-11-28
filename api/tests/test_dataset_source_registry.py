from typing import Any

import pytest

from veodyn_api.registry import (
    DatasetSource,
    dataset_sources,
    empty_registries,
    register_dataset_source_provider,
    restored_registries,
)


class FakeWarehouse:
    def query(self, statement: str, params: dict[str, str] | None = None) -> list[dict[str, Any]]:
        return []


def restrooms() -> DatasetSource:
    return DatasetSource(
        table="restrooms",
        database="historical",
        name="Restroom locations",
        origin="contributed",
        writable=True,
    )


def test_a_registered_provider_contributes_its_datasets() -> None:
    with empty_registries():
        register_dataset_source_provider(lambda client, database: [restrooms()])
        sources = dataset_sources(FakeWarehouse(), "historical")
    assert [source.table for source in sources] == ["restrooms"]


def test_providers_concatenate_in_registration_order() -> None:
    first = DatasetSource(table="a", database="historical", name="A")
    second = DatasetSource(table="b", database="historical", name="B")
    with empty_registries():
        register_dataset_source_provider(lambda client, database: [first])
        register_dataset_source_provider(lambda client, database: [second])
        sources = dataset_sources(FakeWarehouse(), "historical")
    assert [source.table for source in sources] == ["a", "b"]


def test_no_provider_means_no_datasets() -> None:
    with restored_registries():
        register_dataset_source_provider(lambda client, database: [restrooms()])
        assert [source.table for source in dataset_sources(FakeWarehouse(), "historical")] == ["restrooms"]
        with empty_registries():
            assert dataset_sources(FakeWarehouse(), "historical") == []


def test_the_registry_is_restored_after_the_block() -> None:
    with restored_registries():
        register_dataset_source_provider(lambda client, database: [restrooms()])
    with restored_registries():
        assert [source.table for source in dataset_sources(FakeWarehouse(), "historical")] == []


def test_defaults_describe_a_captured_dataset() -> None:
    source = DatasetSource(table="q_trips_9", database="historical", name="Trips")
    assert source.origin == "capture"
    assert source.shadows is None
    assert source.row_count is None
    assert source.description is None
    assert source.writable is False


def test_build_catalog_reads_every_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_span", lambda client, source: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [restrooms()])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert [dataset.id for dataset in datasets] == ["restrooms"]


def test_dataset_ids_unions_every_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [restrooms()])
        ids = catalog_service.dataset_ids(FakeWarehouse(), "historical")
    assert ids == {"restrooms"}


def test_a_shadowed_source_is_dropped() -> None:
    from veodyn_api.services import catalog as catalog_service

    renamed = DatasetSource(table="_road_events_ingested", database="historical", name="Road events")
    view = DatasetSource(
        table="road_events",
        database="historical",
        name="Road events",
        shadows="_road_events_ingested",
        writable=True,
    )
    with empty_registries():
        register_dataset_source_provider(lambda client, database: [renamed])
        register_dataset_source_provider(lambda client, database: [view])
        surviving = catalog_service.apply_shadowing([renamed, view])
    assert [source.table for source in surviving] == ["road_events"]


def test_shadowing_a_name_nobody_registered_is_harmless() -> None:
    from veodyn_api.services import catalog as catalog_service

    view = DatasetSource(table="restrooms", database="historical", name="Restrooms", shadows="_restrooms_ingested")
    assert catalog_service.apply_shadowing([view]) == [view]


def test_a_provider_description_replaces_the_capture_sentence() -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(
        table="restrooms",
        database="historical",
        name="Restroom locations",
        origin="contributed",
        description="Maintained by hand. 12 records.",
    )
    assert catalog_service._describe(source, 12) == "Maintained by hand. 12 records."


def test_a_captured_dataset_keeps_its_sentence() -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(table="q_trips_9", database="historical", name="Trips", query_id=9)
    expected = "Captured from Redash query 9 on every scheduled run. 12,345 rows so far."
    assert catalog_service._describe(source, 12345) == expected


def test_an_empty_description_still_falls_back_to_the_capture_sentence() -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(table="q_trips_9", database="historical", name="Trips", query_id=9, description="")
    expected = "Captured from Redash query 9 on every scheduled run. 12,345 rows so far."
    assert catalog_service._describe(source, 12345) == expected


def test_a_contributed_dataset_with_no_description_is_not_given_a_capture_one() -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(
        table="restrooms", database="historical", name="Restrooms", origin="contributed", description=""
    )
    assert catalog_service._describe(source, 12) == ""


def test_a_provider_row_count_wins_over_system_tables(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(
        table="restrooms", database="historical", name="Restrooms", origin="contributed", row_count=12
    )
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {"historical.restrooms": 0})
    monkeypatch.setattr(catalog_service, "_span", lambda client, s: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [source])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert datasets[0].row_count == 12


def test_a_provider_zero_row_count_is_believed_over_system_tables(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(
        table="restrooms", database="historical", name="Restrooms", origin="contributed", row_count=0
    )
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {"historical.restrooms": 500})
    monkeypatch.setattr(catalog_service, "_span", lambda client, s: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [source])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert datasets[0].row_count == 0


def test_build_catalog_drops_a_shadowed_source(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_span", lambda client, source: (None, None))

    renamed = DatasetSource(table="_road_events_ingested", database="historical", name="Road events")
    view = DatasetSource(
        table="road_events", database="historical", name="Road events", shadows="_road_events_ingested"
    )
    with empty_registries():
        register_dataset_source_provider(lambda client, database: [renamed, view])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert [dataset.id for dataset in datasets] == ["road_events"]


def test_both_new_fields_default_to_a_captured_dataset(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(table="q_trips_9", database="historical", name="Trips", query_id=9)
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_span", lambda client, s: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [source])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert datasets[0].origin == "capture"
    assert datasets[0].writable is False
