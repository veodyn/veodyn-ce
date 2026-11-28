import json
from typing import Any

import httpx
import pytest
import respx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.registry import DatasetSource
from veodyn_api.services import capture_sources as capture_sources_service
from veodyn_api.services import catalog as catalog_service
from veodyn_api.services.clickhouse import (
    ClickHouseClient,
    WarehouseColumnMissing,
    WarehouseDatabaseMissing,
    WarehouseTableMissing,
)
from veodyn_api.settings import Settings

WAREHOUSE = "http://clickhouse.test"


class Warehouse:
    def __init__(self, failure: Exception) -> None:
        self.failure = failure

    def query(self, statement: str, params: dict[str, str] | None = None) -> list[dict[str, Any]]:
        if "shaped_differently" in statement:
            raise self.failure
        return [{"start": "2026-08-01 00:00:00.000", "end": "2026-08-16 00:00:00.000"}]


def sources() -> list[DatasetSource]:
    return [
        DatasetSource(table="q_trips_9", database="historical", name="Trips"),
        DatasetSource(table="shaped_differently", database="historical", name="Odd one"),
    ]


@pytest.fixture(autouse=True)
def _no_other_warehouse_reads(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(catalog_service, "_columns_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service, "_rows_by_table", lambda client, databases: {})
    monkeypatch.setattr(catalog_service.registry, "dataset_sources", lambda client, database: sources())


def test_a_table_without_captured_at_loses_only_its_own_coverage() -> None:
    warehouse = Warehouse(WarehouseColumnMissing(ErrorId.WAREHOUSE_UNREACHABLE, "no such column", status_code=502))
    datasets = catalog_service.build_catalog(warehouse, database="historical", stale_after_minutes=60)
    assert [dataset.id for dataset in datasets] == ["q_trips_9", "shaped_differently"]
    odd = next(dataset for dataset in datasets if dataset.id == "shaped_differently")
    assert odd.coverage.start == ""
    assert odd.coverage.end == ""
    assert odd.freshness.status == "stale"
    healthy = next(dataset for dataset in datasets if dataset.id == "q_trips_9")
    assert healthy.coverage.end == "2026-08-16T00:00:00Z"


def test_a_missing_table_also_loses_only_its_own_coverage() -> None:
    warehouse = Warehouse(WarehouseTableMissing(ErrorId.WAREHOUSE_UNREACHABLE, "no such table", status_code=502))
    datasets = catalog_service.build_catalog(warehouse, database="historical", stale_after_minutes=60)
    assert [dataset.id for dataset in datasets] == ["q_trips_9", "shaped_differently"]
    odd = next(dataset for dataset in datasets if dataset.id == "shaped_differently")
    assert odd.coverage.start == ""
    assert odd.coverage.end == ""
    healthy = next(dataset for dataset in datasets if dataset.id == "q_trips_9")
    assert healthy.coverage.end == "2026-08-16T00:00:00Z"


def test_a_warehouse_outage_is_still_reported() -> None:
    warehouse = Warehouse(ApiError(ErrorId.WAREHOUSE_UNREACHABLE, "connection refused", status_code=502))
    with pytest.raises(ApiError):
        catalog_service.build_catalog(warehouse, database="historical", stale_after_minutes=60)


class SingleQueryWarehouse:
    def __init__(self, failure: Exception) -> None:
        self.failure = failure

    def query(self, statement: str, params: dict[str, str] | None = None) -> list[dict[str, Any]]:
        raise self.failure


def test_capture_sources_still_swallows_a_genuinely_missing_registry_table() -> None:
    warehouse = SingleQueryWarehouse(
        WarehouseTableMissing(ErrorId.WAREHOUSE_UNREACHABLE, "no such table", status_code=502)
    )
    assert capture_sources_service.capture_sources(warehouse, "historical") == []


def test_capture_sources_also_swallows_a_genuinely_missing_database() -> None:
    warehouse = SingleQueryWarehouse(
        WarehouseDatabaseMissing(ErrorId.WAREHOUSE_UNREACHABLE, "no such database", status_code=502)
    )
    assert capture_sources_service.capture_sources(warehouse, "historical") == []


def test_capture_sources_does_not_swallow_a_missing_column() -> None:
    warehouse = SingleQueryWarehouse(
        WarehouseColumnMissing(ErrorId.WAREHOUSE_UNREACHABLE, "no such column", status_code=502)
    )
    with pytest.raises(WarehouseColumnMissing):
        capture_sources_service.capture_sources(warehouse, "historical")


UNKNOWN_IDENTIFIER_BODY = (
    "Code: 47. DB::Exception: Missing columns: 'captured_at' while processing "
    "query: SELECT min(captured_at), max(captured_at) FROM historical.shaped_differently. "
    "(UNKNOWN_IDENTIFIER) (version 25.3.14.14 (official build))"
)


def _clickhouse_error(exception: str) -> httpx.Response:
    body = (
        "{\n"
        '\t"meta":\n\t[\n\n\t],\n\n'
        '\t"data":\n\t[\n\n\t],\n\n'
        '\t"rows": 0,\n\n'
        f'\t"exception": {json.dumps(exception)}\n'
        "}\n"
    )
    return httpx.Response(404, text=body, headers={"content-type": "application/json"})


@respx.mock
def test_code_47_from_a_real_response_body_raises_column_missing() -> None:
    respx.post(WAREHOUSE).mock(return_value=_clickhouse_error(UNKNOWN_IDENTIFIER_BODY))
    client = ClickHouseClient(Settings(clickhouse_url=WAREHOUSE))

    with pytest.raises(WarehouseColumnMissing):
        client.query("SELECT min(captured_at), max(captured_at) FROM historical.shaped_differently")
