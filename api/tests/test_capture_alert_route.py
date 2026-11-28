import json

import httpx
import respx
from fastapi.testclient import TestClient

from tests.test_captures_route import QUERIES, REDASH, SOURCES, SPANS, redash_lists
from tests.test_catalog import RAIL_TABLE, USER, as_user, catalog_api, warehouse_answers

__all__ = ["catalog_api"]

WAREHOUSE_SOURCE_ID = 8


def declare(catalog_api: TestClient, seconds: int | None) -> None:
    catalog_api.put(
        f"/captures/{RAIL_TABLE}/expectation",
        json={"expectedIntervalSeconds": seconds},
        cookies={"session": "s"},
    )


def arm(catalog_api: TestClient, armed: bool) -> httpx.Response:
    return catalog_api.put(f"/captures/{RAIL_TABLE}/alert", json={"armed": armed}, cookies={"session": "s"})


@respx.mock
def test_arming_writes_a_probe_and_an_alert_and_links_them(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers(SPANS)
    redash_lists(QUERIES, SOURCES)
    created_query = respx.post(f"{REDASH}/api/queries").mock(return_value=httpx.Response(200, json={"id": 4242}))
    created_alert = respx.post(f"{REDASH}/api/alerts").mock(return_value=httpx.Response(200, json={"id": 99}))

    declare(catalog_api, 300)
    armed = arm(catalog_api, True)

    assert armed.status_code == 204
    probe = json.loads(created_query.calls[0].request.content)
    assert "max(captured_at)" in probe["query"]
    assert "seconds_since_last_row" in probe["query"]
    assert RAIL_TABLE in probe["query"]
    assert probe["data_source_id"] == WAREHOUSE_SOURCE_ID
    assert probe["is_draft"] is False
    assert probe["schedule"]["interval"] == 150

    alert = json.loads(created_alert.calls[0].request.content)
    assert alert["query_id"] == 4242
    assert alert["options"]["value"] == 600
    assert alert["options"]["op"] == ">"
    assert alert["options"]["column"] == "seconds_since_last_row"

    feeds = {f["id"]: f for f in catalog_api.get("/captures", cookies={"session": "s"}).json()}
    assert feeds[RAIL_TABLE]["alertId"] == 99


@respx.mock
def test_arming_needs_a_declared_expectation_first(catalog_api: TestClient) -> None:
    as_user(USER)

    response = catalog_api.put(
        "/captures/historical.q_never_declared_7/alert", json={"armed": True}, cookies={"session": "s"}
    )

    assert response.status_code == 422
    assert response.json()["error"]["id"] == "VEODYN_CAPTURE_NOT_WATCHABLE"


@respx.mock
def test_a_capture_query_the_caller_cannot_read_is_not_watchable(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers(SPANS)
    redash_lists([], SOURCES)
    created_query = respx.post(f"{REDASH}/api/queries").mock(return_value=httpx.Response(200, json={"id": 4242}))

    declare(catalog_api, 300)
    response = arm(catalog_api, True)

    assert response.status_code == 422
    assert response.json()["error"]["id"] == "VEODYN_CAPTURE_NOT_WATCHABLE"
    assert not created_query.called


@respx.mock
def test_moving_the_interval_moves_the_threshold(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers(SPANS)
    redash_lists(QUERIES, SOURCES)
    respx.post(f"{REDASH}/api/queries").mock(return_value=httpx.Response(200, json={"id": 4242}))
    respx.post(f"{REDASH}/api/alerts").mock(return_value=httpx.Response(200, json={"id": 99}))
    respx.get(f"{REDASH}/api/alerts/99").mock(
        return_value=httpx.Response(200, json={"id": 99, "options": {"muted": True, "custom_subject": "mine"}})
    )
    updated = respx.post(f"{REDASH}/api/alerts/99").mock(return_value=httpx.Response(200, json={"id": 99}))

    declare(catalog_api, 300)
    arm(catalog_api, True)
    declare(catalog_api, 3600)

    written = json.loads(updated.calls[-1].request.content)
    assert written["options"]["value"] == 7200
    assert written["options"]["muted"] is True
    assert written["options"]["custom_subject"] == "mine"


@respx.mock
def test_disarming_takes_down_the_alert_then_the_probe(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers(SPANS)
    redash_lists(QUERIES, SOURCES)
    respx.post(f"{REDASH}/api/queries").mock(return_value=httpx.Response(200, json={"id": 4242}))
    respx.post(f"{REDASH}/api/alerts").mock(return_value=httpx.Response(200, json={"id": 99}))
    order: list[str] = []
    respx.delete(f"{REDASH}/api/alerts/99").mock(
        side_effect=lambda request: order.append("alert") or httpx.Response(200)
    )
    respx.delete(f"{REDASH}/api/queries/4242").mock(
        side_effect=lambda request: order.append("query") or httpx.Response(200)
    )

    declare(catalog_api, 300)
    arm(catalog_api, True)
    disarmed = arm(catalog_api, False)

    assert disarmed.status_code == 204
    assert order == ["alert", "query"]
    feeds = {f["id"]: f for f in catalog_api.get("/captures", cookies={"session": "s"}).json()}
    assert feeds[RAIL_TABLE]["alertId"] is None


@respx.mock
def test_clearing_the_expectation_takes_the_alert_with_it(catalog_api: TestClient) -> None:
    as_user(USER)
    warehouse_answers(SPANS)
    redash_lists(QUERIES, SOURCES)
    respx.post(f"{REDASH}/api/queries").mock(return_value=httpx.Response(200, json={"id": 4242}))
    respx.post(f"{REDASH}/api/alerts").mock(return_value=httpx.Response(200, json={"id": 99}))
    deleted = respx.delete(f"{REDASH}/api/alerts/99").mock(return_value=httpx.Response(200))
    respx.delete(f"{REDASH}/api/queries/4242").mock(return_value=httpx.Response(200))

    declare(catalog_api, 300)
    arm(catalog_api, True)
    declare(catalog_api, None)

    assert deleted.called
