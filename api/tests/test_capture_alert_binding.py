import json

import httpx
import pytest
import respx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services import capture_alert
from veodyn_api.services.redash import RedashClient

REDASH = "http://redash.test"

GBFS_CONNECTOR = {"id": 1, "name": "GBFS", "type": "url"}
WAREHOUSE = {"id": 8, "name": "Historical", "type": "clickhouse"}


@pytest.fixture
def client() -> RedashClient:
    return RedashClient(REDASH)


def redash_has(sources: list[dict[str, object]]) -> respx.Route:
    respx.get(f"{REDASH}/api/data_sources").mock(return_value=httpx.Response(200, json=sources))
    respx.post(f"{REDASH}/api/alerts").mock(return_value=httpx.Response(200, json={"id": 77}))
    return respx.post(f"{REDASH}/api/queries").mock(return_value=httpx.Response(200, json={"id": 41}))


def arm(client: RedashClient) -> tuple[int, int]:
    return capture_alert.arm(
        client,
        capture_id="q_bike_share_stations_1",
        capture_name="Metro stations",
        database="historical",
        table="q_bike_share_stations_1",
        expected_interval_seconds=300,
        api_key="service",
    )


@respx.mock
def test_the_probe_is_bound_to_the_warehouse_not_the_capture_connector(client: RedashClient) -> None:
    created = redash_has([GBFS_CONNECTOR, WAREHOUSE])

    query_id, alert_id = arm(client)

    body = json.loads(created.calls.last.request.content)
    assert body["data_source_id"] == WAREHOUSE["id"]
    assert "historical.q_bike_share_stations_1" in body["query"]
    assert (query_id, alert_id) == (41, 77)


@respx.mock
def test_no_warehouse_source_refuses_before_a_probe_is_written(client: RedashClient) -> None:
    created = redash_has([GBFS_CONNECTOR])

    with pytest.raises(ApiError) as refusal:
        arm(client)

    assert refusal.value.error_id == ErrorId.WAREHOUSE_SOURCE_UNRESOLVABLE
    assert not created.called


def test_merged_options_drops_the_pre_rename_label() -> None:
    stored = {"feed_id": "historical.q_demo_1", "muted": True}
    merged = capture_alert.merged_options(stored, 3600, "historical.q_demo_1")
    assert "feed_id" not in merged
    assert merged["capture_id"] == "historical.q_demo_1"
    assert merged["muted"] is True
