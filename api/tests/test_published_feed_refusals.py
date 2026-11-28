from typing import Any

import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from tests.published_feed_route_stubs import (
    ADMIN,
    BODY,
    BOUND_COLUMNS,
    ORG,
    REBOUND,
    REBOUND_COLUMNS,
    as_user,
    auth,
    binding,
    create,
    query_is_unreadable,
    set_columns,
)
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.schemas.published_feed import PG_INT_MAX


def refusal(api: TestClient, db: Session, body: dict[str, Any], status: int, error_id: str) -> dict[str, Any]:
    response = create(api, body)
    assert response.status_code == status
    payload: dict[str, Any] = response.json()
    assert payload["error"]["id"] == error_id
    assert db.get(PublishedFeed, (ORG, body["slug"])) is None
    return payload


@respx.mock
def test_a_map_naming_an_absent_column_is_refused(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, ("bus", "lat"))

    payload = refusal(api, db, BODY, 422, "VEODYN_PUBLISHED_FEED_BINDING_INVALID")

    assert "lon" in payload["error"]["message"]


@respx.mock
def test_a_structurally_broken_map_is_refused_even_unvalidated(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, ())

    refusal(api, db, {**BODY, "columnMap": {"vehicle_id": "bus"}}, 422, "VEODYN_PUBLISHED_FEED_BINDING_INVALID")


@respx.mock
def test_a_query_nobody_can_read_is_refused_rather_than_saved_unvalidated(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    query_is_unreadable(404)

    payload = refusal(api, db, BODY, 422, "VEODYN_PUBLISHED_FEED_QUERY_UNREADABLE")

    assert "42" in payload["error"]["message"]


@respx.mock
def test_a_query_the_service_may_not_see_is_refused_too(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    query_is_unreadable(403)

    refusal(api, db, BODY, 422, "VEODYN_PUBLISHED_FEED_QUERY_UNREADABLE")


@respx.mock
def test_redash_being_down_is_not_a_verdict_about_the_binding(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    query_is_unreadable(503)

    refusal(api, db, BODY, 503, "VEODYN_REDASH_UNREACHABLE")


@respx.mock
def test_a_version_this_service_does_not_publish_is_refused(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    payload = refusal(api, db, {**BODY, "version": "1.0"}, 422, "VEODYN_INVALID_REQUEST")

    assert "version" in payload["error"]["message"]


@respx.mock
def test_a_slug_shadowing_the_capabilities_route_is_refused(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    payload = refusal(api, db, {**BODY, "slug": "capabilities"}, 422, "VEODYN_INVALID_REQUEST")

    assert "capabilities" in payload["error"]["message"]
    assert "reserved" in payload["error"]["message"]


@respx.mock
def test_a_query_id_outside_postgres_integer_is_a_422_not_a_500(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    payload = refusal(api, db, {**BODY, "queryId": PG_INT_MAX + 1}, 422, "VEODYN_INVALID_REQUEST")

    assert "queryId" in payload["error"]["message"]


@respx.mock
def test_a_last_good_cap_outside_postgres_integer_is_a_422_not_a_500(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    oversized = {**BODY, "onError": "last_good", "lastGoodMaxAgeSeconds": PG_INT_MAX + 1}

    payload = refusal(api, db, oversized, 422, "VEODYN_INVALID_REQUEST")

    assert "lastGoodMaxAgeSeconds" in payload["error"]["message"]


@respx.mock
def test_last_good_without_a_cap_is_refused(api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    refusal(api, db, {**BODY, "onError": "last_good"}, 422, "VEODYN_INVALID_REQUEST")


@respx.mock
def test_block_may_not_carry_a_cap(api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    refusal(api, db, {**BODY, "onError": "block", "lastGoodMaxAgeSeconds": 60}, 422, "VEODYN_INVALID_REQUEST")


@respx.mock
def test_an_edit_whose_body_names_a_different_feed_is_refused(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, REBOUND_COLUMNS)
    assert create(api).status_code == 201

    response = api.put("/published-feeds/vehicles", json={**REBOUND, "slug": "alerts"}, headers=auth())

    assert response.status_code == 422
    assert response.json()["error"]["id"] == "VEODYN_INVALID_REQUEST"
    assert "alerts" in response.json()["error"]["message"]
    assert binding(db).revision == 1
    assert binding(db).column_map == BODY["columnMap"]


@respx.mock
def test_losing_the_create_race_is_a_409_not_a_500(
    api: TestClient, db: Session, engine: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    rival = sessionmaker(bind=engine, expire_on_commit=False)()

    def _columns(*args: Any, **kwargs: Any) -> tuple[str, ...]:
        if not rival.get(PublishedFeed, (ORG, "vehicles")):
            rival.add(
                PublishedFeed(
                    org_slug=ORG,
                    slug="vehicles",
                    revision=1,
                    query_id=42,
                    standard="gtfs-rt",
                    version="2.0",
                    entity="vehicle_positions",
                    static_gtfs_ref=BODY["staticGtfsRef"],
                    column_map=BODY["columnMap"],
                    on_error="block",
                    visibility="private",
                    created_by_user_id=99,
                )
            )
            rival.commit()
        return BOUND_COLUMNS

    set_columns(monkeypatch, BOUND_COLUMNS)
    monkeypatch.setattr("veodyn_api.routers.published_feeds.query_result_columns", _columns)

    response = create(api)

    assert response.status_code == 409
    assert response.json()["error"]["id"] == "VEODYN_PUBLISHED_FEED_SLUG_TAKEN"
    assert db.query(PublishedFeed).count() == 1
    assert binding(db).created_by_user_id == 99
    rival.close()
