from collections.abc import Iterator
from typing import cast

import httpx
import pytest
import respx

from tests.catalog_stubs import grounding_settings, mock_data_sources
from tests.conftest import REDASH_TEST_URL
from veodyn_api.schemas.catalog import DatasetCoverageOut, DatasetFreshnessOut, DatasetOut
from veodyn_api.services import ai_catalog_grounding
from veodyn_api.services.ai_catalog_grounding import CreateKind, build_grounding, clear_grounding_cache
from veodyn_api.services.ai_grounding import MAX_GROUNDED_DATASETS
from veodyn_api.services.redash import RedashClient
from veodyn_api.settings import Settings

ALL_KINDS = ("query", "dashboard", "kpi", "report", "snippet", "message")


@pytest.fixture(autouse=True)
def _clear_grounding() -> Iterator[None]:
    clear_grounding_cache()
    yield
    clear_grounding_cache()


def dataset_at(table: str, day: str) -> DatasetOut:
    return DatasetOut(
        id=table,
        name=table,
        description="",
        domain=None,
        schema=[],
        freshness=DatasetFreshnessOut(last_updated_at=f"{day}T00:00:00Z", status="fresh"),
        coverage=DatasetCoverageOut(start="", end=""),
        row_count=1,
        sources=[],
        tags=[],
        sample_query_id=None,
    )


def catalog_settings() -> Settings:
    return Settings(redash_url=REDASH_TEST_URL, ai_max_grounded_queries=60, clickhouse_url="http://clickhouse:8123")


@respx.mock
def test_the_grounding_cache_is_keyed_by_kind() -> None:
    mock_data_sources((1, "Warehouse"))
    listing = respx.get(f"{REDASH_TEST_URL}/api/queries").mock(
        return_value=httpx.Response(200, json={"results": [{"id": 11, "name": "Speeds", "updated_at": "2026-07-20"}]})
    )
    redash, settings = RedashClient(REDASH_TEST_URL), grounding_settings()

    report = build_grounding("report", redash=redash, api_key="k", settings=settings)
    snippet = build_grounding("snippet", redash=redash, api_key="k", settings=settings)
    again = build_grounding("report", redash=redash, api_key="k", settings=settings)

    assert [one.id for one in report.queries] == [11]
    assert snippet.queries == ()
    assert again.queries == report.queries
    assert listing.call_count == 1


def test_every_kind_is_given_the_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    catalog = [dataset_at("regional_speeds", "2026-07-27")]
    monkeypatch.setattr(ai_catalog_grounding, "build_catalog", lambda *_args, **_kwargs: catalog)
    monkeypatch.setattr(ai_catalog_grounding, "get_clickhouse_client", lambda _settings: object())
    monkeypatch.setattr(ai_catalog_grounding, "list_queries", lambda *_args, **_kwargs: [])
    settings = catalog_settings()

    tables = {
        name: build_grounding(
            cast(CreateKind, name), redash=RedashClient(REDASH_TEST_URL), api_key="k", settings=settings
        ).datasets
        for name in ALL_KINDS
    }

    assert {name: [one.id for one in datasets] for name, datasets in tables.items()} == {
        name: ["regional_speeds"] for name in tables
    }


def test_the_catalog_is_built_once_for_all_five_kinds(monkeypatch: pytest.MonkeyPatch) -> None:
    builds = 0

    def counted(*_args: object, **_kwargs: object) -> list[DatasetOut]:
        nonlocal builds
        builds += 1
        return [dataset_at("regional_speeds", "2026-07-27")]

    monkeypatch.setattr(ai_catalog_grounding, "build_catalog", counted)
    monkeypatch.setattr(ai_catalog_grounding, "get_clickhouse_client", lambda _settings: object())
    monkeypatch.setattr(ai_catalog_grounding, "list_queries", lambda *_args, **_kwargs: [])
    settings = catalog_settings()

    for name in ALL_KINDS:
        build_grounding(cast(CreateKind, name), redash=RedashClient(REDASH_TEST_URL), api_key="k", settings=settings)

    assert builds == 1


def test_the_catalog_grounding_keeps_the_freshest_datasets_and_no_more(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    everything = [dataset_at(f"table_{index:03d}", f"2026-07-{index % 28 + 1:02d}") for index in range(120)]
    monkeypatch.setattr(ai_catalog_grounding, "build_catalog", lambda *_args, **_kwargs: everything)
    monkeypatch.setattr(ai_catalog_grounding, "get_clickhouse_client", lambda _settings: object())
    settings = catalog_settings()

    grounding = build_grounding("query", redash=RedashClient(REDASH_TEST_URL), api_key="k", settings=settings)

    assert len(grounding.datasets) == MAX_GROUNDED_DATASETS
    kept = [dataset.freshness.last_updated_at for dataset in grounding.datasets]
    assert kept == sorted(kept, reverse=True)
    dropped = {dataset.id for dataset in everything} - {dataset.id for dataset in grounding.datasets}
    assert min(kept) >= max(dataset.freshness.last_updated_at for dataset in everything if dataset.id in dropped)


def test_the_query_kind_makes_no_redash_call(monkeypatch: pytest.MonkeyPatch) -> None:
    catalog = [dataset_at("regional_speeds", "2026-07-27")]
    monkeypatch.setattr(ai_catalog_grounding, "build_catalog", lambda *_args, **_kwargs: catalog)
    monkeypatch.setattr(ai_catalog_grounding, "get_clickhouse_client", lambda _settings: object())

    def refuse(*_args: object, **_kwargs: object) -> list[object]:
        raise AssertionError("the catalog must not need the Redash service account")

    monkeypatch.setattr(ai_catalog_grounding, "list_queries", refuse)
    monkeypatch.setattr(ai_catalog_grounding, "data_source_names", refuse)

    grounding = build_grounding("query", redash=RedashClient(REDASH_TEST_URL), api_key="", settings=catalog_settings())

    assert [one.id for one in grounding.datasets] == ["regional_speeds"]
    assert grounding.queries == ()
