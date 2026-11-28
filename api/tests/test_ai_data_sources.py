import httpx
import pytest
import respx

from tests.catalog_stubs import grounding_settings, mock_data_sources
from tests.conftest import REDASH_TEST_URL
from veodyn_api.services.ai_catalog_grounding import build_grounding, clear_grounding_cache
from veodyn_api.services.ai_grounding import GroundedQuery
from veodyn_api.services.redash import RedashClient
from veodyn_api.services.redash_lookups import data_source_names


@pytest.fixture(autouse=True)
def _clear_grounding() -> None:
    clear_grounding_cache()


def mock_query_listing() -> None:
    respx.get(f"{REDASH_TEST_URL}/api/queries").mock(
        return_value=httpx.Response(
            200,
            json={
                "results": [
                    {"id": 11, "name": "Speeds by corridor", "updated_at": "2026-07-20", "data_source_id": 1},
                    {"id": 12, "name": "Boardings by stop", "updated_at": "2026-07-19", "data_source_id": 2},
                ]
            },
        )
    )


def test_a_query_row_says_what_it_reads() -> None:
    query = GroundedQuery(id=11, name="Speeds", description="", tags=[], updated_at="", source="Warehouse")

    assert query.as_prompt_row()["reads"] == "Warehouse"


def test_a_query_with_no_known_source_says_nothing_rather_than_guessing() -> None:
    query = GroundedQuery(id=11, name="Speeds", description="", tags=[], updated_at="")

    assert "reads" not in query.as_prompt_row()


@respx.mock
def test_the_names_come_from_redash_and_junk_rows_are_skipped() -> None:
    respx.get(f"{REDASH_TEST_URL}/api/data_sources").mock(
        return_value=httpx.Response(
            200,
            json=[
                {"id": 1, "name": "Warehouse", "type": "clickhouse"},
                {"id": 2, "name": "Ops Postgres", "type": "pg"},
                {"id": 3, "name": ""},
                {"name": "no id at all"},
            ],
        )
    )

    assert data_source_names(RedashClient(REDASH_TEST_URL), api_key="k") == {1: "Warehouse", 2: "Ops Postgres"}


@respx.mock
def test_a_source_lookup_that_fails_costs_the_labels_and_not_the_queries() -> None:
    respx.get(f"{REDASH_TEST_URL}/api/data_sources").mock(return_value=httpx.Response(500))
    mock_query_listing()

    grounding = build_grounding(
        "dashboard", redash=RedashClient(REDASH_TEST_URL), api_key="k", settings=grounding_settings()
    )

    assert [one.id for one in grounding.queries] == [11, 12]
    assert [one.source for one in grounding.queries] == ["", ""]


@respx.mock
def test_the_listed_queries_arrive_labelled_with_what_each_one_reads() -> None:
    mock_data_sources((1, "Warehouse"), (2, "Ops Postgres"))
    mock_query_listing()

    grounding = build_grounding(
        "dashboard", redash=RedashClient(REDASH_TEST_URL), api_key="k", settings=grounding_settings()
    )

    assert {one.id: one.source for one in grounding.queries} == {11: "Warehouse", 12: "Ops Postgres"}
