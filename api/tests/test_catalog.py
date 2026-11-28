from typing import Any

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from tests.conftest import REDASH_TEST_URL, session_payload

REDASH = REDASH_TEST_URL
WAREHOUSE = "http://clickhouse.test"

USER = session_payload(user_id=7, name="Jane Analyst", email="jane@x.org")

REGISTRY = [
    {
        "query_id": 32,
        "table_name": "historical.q_regional_demo_bikeshare_stations_32",
        "query_name": "Regional Demo - Bikeshare: stations",
    },
    {
        "query_id": 21,
        "table_name": "historical.q_regional_demo_transit_rail_vehicle_positions_21",
        "query_name": "Regional Demo - Transit: rail vehicle positions",
    },
]

RAIL_TABLE = "q_regional_demo_transit_rail_vehicle_positions_21"
BIKE_TABLE = "q_regional_demo_bikeshare_stations_32"


def column(table: str, name: str, type_: str) -> dict[str, str]:
    return {"database": "historical", "table": table, "name": name, "type": type_}


COLUMNS = [
    column(RAIL_TABLE, "captured_at", "DateTime64(3, 'UTC')"),
    column(RAIL_TABLE, "query_id", "UInt32"),
    column(RAIL_TABLE, "vehicle_id", "String"),
    column(BIKE_TABLE, "captured_at", "DateTime64(3, 'UTC')"),
    column(BIKE_TABLE, "bikes", "Int32"),
]

TABLES = [
    {"database": "historical", "name": RAIL_TABLE, "total_rows": 148_233},
    {"database": "historical", "name": BIKE_TABLE, "total_rows": 0},
]


def warehouse_answers(spans: dict[str, dict[str, str]] | None = None) -> None:
    spans = spans or {}

    def handler(request: httpx.Request) -> httpx.Response:
        sql = request.content.decode()
        if "_catalog" in sql:
            return httpx.Response(200, json={"data": REGISTRY})
        if "system.columns" in sql:
            return httpx.Response(200, json={"data": COLUMNS})
        if "system.tables" in sql:
            return httpx.Response(200, json={"data": TABLES})
        if "min(captured_at)" in sql:
            for table, span in spans.items():
                if table in sql:
                    return httpx.Response(200, json={"data": [span]})
            return httpx.Response(200, json={"data": [{"start": None, "end": None}]})
        return httpx.Response(500, text=f"unrouted statement: {sql}")

    respx.post(WAREHOUSE).mock(side_effect=handler)


@pytest.fixture
def catalog_api(api: TestClient, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("VEODYN_CLICKHOUSE_URL", WAREHOUSE)
    from veodyn_api.settings import get_settings

    get_settings.cache_clear()
    return api


def as_user(payload: dict[str, Any]) -> None:
    respx.get(f"{REDASH}/api/session").mock(return_value=httpx.Response(200, json=payload))


@respx.mock
def test_unauthenticated_callers_get_nothing(catalog_api: TestClient) -> None:
    respx.get(f"{REDASH}/api/session").mock(return_value=httpx.Response(404))
    warehouse_answers()

    response = catalog_api.get("/catalog")

    assert response.status_code == 401
    assert response.json()["error"]["id"] == "VEODYN_UNAUTHENTICATED"


@respx.mock
def test_returns_every_captured_table_in_the_catalog_shape(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers(
        {
            "positions_21": {"start": "2026-07-01 00:00:00.000", "end": "2026-07-25 11:30:00.000"},
        }
    )

    response = catalog_api.get("/catalog", cookies={"session": "s"})

    assert response.status_code == 200
    datasets = response.json()
    assert [d["id"] for d in datasets] == [
        "q_regional_demo_bikeshare_stations_32",
        "q_regional_demo_transit_rail_vehicle_positions_21",
    ]

    rail = next(d for d in datasets if d["id"].endswith("_21"))
    assert set(rail) == {
        "id",
        "name",
        "description",
        "domain",
        "schema",
        "freshness",
        "coverage",
        "rowCount",
        "sources",
        "tags",
        "sampleQueryId",
        "origin",
        "writable",
    }
    assert rail["name"] == "Regional Demo - Transit: rail vehicle positions"
    assert rail["rowCount"] == 148_233
    assert rail["sampleQueryId"] == 21
    assert rail["tags"] == []
    assert [c["name"] for c in rail["schema"]] == ["captured_at", "query_id", "vehicle_id"]
    assert rail["coverage"] == {"start": "2026-07-01T00:00:00Z", "end": "2026-07-25T11:30:00Z"}
    assert rail["freshness"]["lastUpdatedAt"] == "2026-07-25T11:30:00Z"


@respx.mock
def test_marks_a_table_stale_once_nothing_new_lands(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers({"positions_21": {"start": "2020-01-01 00:00:00.000", "end": "2020-01-02 00:00:00.000"}})

    datasets = catalog_api.get("/catalog", cookies={"session": "s"}).json()

    rail = next(d for d in datasets if d["id"].endswith("_21"))
    assert rail["freshness"]["status"] == "stale"


@respx.mock
def test_states_no_coverage_for_a_table_that_has_captured_nothing(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers()

    datasets = catalog_api.get("/catalog", cookies={"session": "s"}).json()

    bikes = next(d for d in datasets if d["id"].endswith("_32"))
    assert bikes["coverage"] == {"start": "", "end": ""}
    assert bikes["freshness"] == {
        "lastUpdatedAt": "",
        "status": "stale",
        "captureId": "q_regional_demo_bikeshare_stations_32",
    }
    assert bikes["rowCount"] == 0


@respx.mock
def test_filters_on_the_q_the_catalog_page_sends(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers()

    datasets = catalog_api.get("/catalog", params={"q": "bikeshare"}, cookies={"session": "s"}).json()

    assert [d["id"] for d in datasets] == ["q_regional_demo_bikeshare_stations_32"]


@respx.mock
def test_says_so_when_no_warehouse_is_configured(api: TestClient) -> None:
    as_user(USER)

    response = api.get("/catalog", cookies={"session": "s"})

    assert response.status_code == 503
    assert response.json()["error"]["id"] == "VEODYN_WAREHOUSE_NOT_CONFIGURED"


@respx.mock
def test_reports_an_unreachable_warehouse_as_a_named_cause(catalog_api: TestClient) -> None:
    as_user(USER)
    respx.post(WAREHOUSE).mock(side_effect=httpx.ConnectError("refused"))

    response = catalog_api.get("/catalog", cookies={"session": "s"})

    assert response.status_code == 502
    assert response.json()["error"]["id"] == "VEODYN_WAREHOUSE_UNREACHABLE"


@respx.mock
def test_never_names_a_table_it_cannot_verify(catalog_api: TestClient) -> None:
    as_user(USER)

    def handler(request: httpx.Request) -> httpx.Response:
        sql = request.content.decode()
        if "_catalog" in sql:
            registry = [{"query_id": 1, "table_name": "historical.x; DROP TABLE y", "query_name": "bad"}]
            return httpx.Response(200, json={"data": registry})
        return httpx.Response(200, json={"data": []})

    route = respx.post(WAREHOUSE).mock(side_effect=handler)

    assert catalog_api.get("/catalog", cookies={"session": "s"}).json() == []
    statements = [call.request.content.decode() for call in route.calls]
    assert not any("DROP TABLE" in sql for sql in statements)
