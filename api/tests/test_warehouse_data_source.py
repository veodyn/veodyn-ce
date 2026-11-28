import httpx
import pytest
import respx

from tests.conftest import REDASH_TEST_URL
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash import RedashClient
from veodyn_api.services.redash_lookups import warehouse_data_source_id

REDASH = REDASH_TEST_URL

SOURCES = [
    {"id": 1, "name": "GBFS", "type": "url"},
    {"id": 4, "name": "OpenWeatherMap", "type": "url"},
    {"id": 8, "name": "Historical warehouse", "type": "clickhouse"},
]


@pytest.fixture
def redash():
    client = RedashClient(REDASH)
    yield client
    client.close()


def sources_are(rows):
    respx.get(f"{REDASH}/api/data_sources").mock(return_value=httpx.Response(200, json=rows))


@respx.mock
def test_the_clickhouse_source_is_the_one_picked(redash):
    sources_are(SOURCES)

    assert warehouse_data_source_id(redash, api_key="service") == 8


@respx.mock
def test_a_deployment_with_no_clickhouse_source_is_refused(redash):
    sources_are([row for row in SOURCES if row["type"] != "clickhouse"])

    with pytest.raises(ApiError) as refusal:
        warehouse_data_source_id(redash, api_key="service")

    assert refusal.value.error_id == ErrorId.WAREHOUSE_SOURCE_UNRESOLVABLE


@respx.mock
def test_two_clickhouse_sources_are_refused_rather_than_guessed(redash):
    sources_are([*SOURCES, {"id": 9, "name": "Warehouse replica", "type": "clickhouse"}])

    with pytest.raises(ApiError) as refusal:
        warehouse_data_source_id(redash, api_key="service")

    assert refusal.value.error_id == ErrorId.WAREHOUSE_SOURCE_UNRESOLVABLE


@respx.mock
def test_an_unreachable_redash_refuses_rather_than_binding(redash):
    respx.get(f"{REDASH}/api/data_sources").mock(return_value=httpx.Response(502))

    with pytest.raises(ApiError):
        warehouse_data_source_id(redash, api_key="service")


@respx.mock
def test_a_row_without_an_integer_id_is_not_a_candidate(redash):
    sources_are([{"id": None, "name": "Broken", "type": "clickhouse"}, *SOURCES])

    assert warehouse_data_source_id(redash, api_key="service") == 8
