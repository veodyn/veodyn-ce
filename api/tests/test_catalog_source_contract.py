import pytest

from veodyn_api.registry import DatasetSource, empty_registries, register_dataset_source_provider


class FakeWarehouse:
    def query(self, statement: str, params: dict[str, str] | None = None) -> list[dict[str, str]]:
        return []


def test_dataset_ids_drops_a_shadowed_source() -> None:
    from veodyn_api.services import catalog as catalog_service

    renamed = DatasetSource(table="_road_events_ingested", database="historical", name="Road events")
    view = DatasetSource(
        table="road_events", database="historical", name="Road events", shadows="_road_events_ingested"
    )
    with empty_registries():
        register_dataset_source_provider(lambda client, database: [renamed, view])
        ids = catalog_service.dataset_ids(FakeWarehouse(), "historical")
    assert ids == {"road_events"}


def test_a_contributed_dataset_names_no_feed(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(table="restrooms", database="historical", name="Restrooms", origin="contributed")
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_span", lambda client, s: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [source])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert datasets[0].freshness.capture_id is None


def test_a_captured_dataset_still_names_its_feed(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(table="q_trips_9", database="historical", name="Trips", query_id=9)
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_span", lambda client, s: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [source])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert datasets[0].freshness.capture_id == "q_trips_9"


def test_build_catalog_passes_through_a_contributed_writable_source(monkeypatch: pytest.MonkeyPatch) -> None:
    from veodyn_api.services import catalog as catalog_service

    source = DatasetSource(
        table="restrooms", database="historical", name="Restrooms", origin="contributed", writable=True
    )
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_span", lambda client, s: (None, None))

    with empty_registries():
        register_dataset_source_provider(lambda client, database: [source])
        datasets = catalog_service.build_catalog(FakeWarehouse(), database="historical", stale_after_minutes=60)
    assert datasets[0].origin == "contributed"
    assert datasets[0].writable is True
