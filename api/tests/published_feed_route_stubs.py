from typing import Any

import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import REDASH_TEST_URL, session_payload
from tests.publish_stubs import attempt_row
from veodyn_api.models.published_feed import PublishedFeed

REDASH = REDASH_TEST_URL

ADMIN = session_payload(user_id=7, name="Ada Admin", email="ada@x.org", permissions=["admin"])
MEMBER = session_payload(user_id=9, name="Mo Member", email="mo@x.org", permissions=["execute_query"])

ORG = "default"

OTHER_ORG = "elsewhere"
OTHER_ADMIN = session_payload(
    user_id=11, name="Bo Border", email="bo@y.org", permissions=["admin"], org_slug=OTHER_ORG
)

BODY: dict[str, Any] = {
    "slug": "vehicles",
    "queryId": 42,
    "standard": "gtfs-rt",
    "version": "2.0",
    "entity": "vehicle_positions",
    "staticGtfsRef": "https://example.org/gtfs.zip",
    "columnMap": {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"},
    "onError": "block",
    "visibility": "private",
}

REBOUND: dict[str, Any] = {**BODY, "columnMap": {**BODY["columnMap"], "bearing": "heading"}}

BOUND_COLUMNS = ("bus", "lat", "lon")
REBOUND_COLUMNS = ("bus", "lat", "lon", "heading")


def as_user(payload: dict[str, Any]) -> None:
    respx.get(f"{REDASH}/api/session").mock(return_value=httpx.Response(200, json=payload))


def auth(cookie: str = "ada") -> dict[str, str]:
    return {"cookie": f"session={cookie}"}


def query_is_readable(query_id: int = 42) -> None:
    respx.get(f"{REDASH}/api/queries/{query_id}").mock(return_value=httpx.Response(200, json={"id": query_id}))


def query_is_unreadable(status: int = 404, query_id: int = 42) -> None:
    respx.get(f"{REDASH}/api/queries/{query_id}").mock(return_value=httpx.Response(status, json={"message": "no"}))


def set_columns(monkeypatch: pytest.MonkeyPatch, values: tuple[str, ...]) -> None:
    query_is_readable()
    monkeypatch.setattr(
        "veodyn_api.routers.published_feeds.query_result_columns",
        lambda *args, **kwargs: values,
    )


def record_column_reads(monkeypatch: pytest.MonkeyPatch, values: tuple[str, ...]) -> list[tuple[Any, ...]]:
    calls: list[tuple[Any, ...]] = []

    def _columns(*args: Any, **kwargs: Any) -> tuple[str, ...]:
        calls.append(args)
        return values

    query_is_readable()
    monkeypatch.setattr("veodyn_api.routers.published_feeds.query_result_columns", _columns)
    return calls


def create(api: TestClient, body: dict[str, Any] | None = None) -> httpx.Response:
    return api.post("/published-feeds", json=body if body is not None else BODY, headers=auth())


def binding(db: Session, slug: str = "vehicles") -> PublishedFeed:
    feed = db.get(PublishedFeed, (ORG, slug))
    assert feed is not None
    return feed


def put_it_on_the_air(db: Session, feed: PublishedFeed) -> None:
    db.add(attempt_row(feed))
    db.commit()
