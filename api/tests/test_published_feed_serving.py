import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.published_feed_route_stubs import (
    ADMIN,
    BODY,
    BOUND_COLUMNS,
    MEMBER,
    REBOUND,
    REBOUND_COLUMNS,
    as_user,
    auth,
    binding,
    create,
    put_it_on_the_air,
    query_is_unreadable,
    set_columns,
)
from veodyn_api.models.publish_attempt import PublishAttempt
from veodyn_api.services.publish_engine import current_artifact


@respx.mock
def test_editing_a_binding_takes_the_feed_off_the_air(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, REBOUND_COLUMNS)
    assert create(api).status_code == 201
    feed = binding(db)
    put_it_on_the_air(db, feed)
    assert current_artifact(db, feed) is not None

    assert api.put("/published-feeds/vehicles", json=REBOUND, headers=auth()).status_code == 200

    assert current_artifact(db, feed) is None


@respx.mock
def test_a_cosmetic_edit_takes_the_feed_off_the_air_too(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    assert create(api).status_code == 201
    feed = binding(db)
    put_it_on_the_air(db, feed)

    response = api.put("/published-feeds/vehicles", json={**BODY, "visibility": "public"}, headers=auth())

    assert response.status_code == 200
    assert current_artifact(db, feed) is None


@respx.mock
def test_the_artifact_survives_the_edit_that_stopped_serving_it(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, REBOUND_COLUMNS)
    assert create(api).status_code == 201
    feed = binding(db)
    put_it_on_the_air(db, feed)

    assert api.put("/published-feeds/vehicles", json=REBOUND, headers=auth()).status_code == 200

    stored = db.query(PublishAttempt).one()
    assert stored.decision == "published"
    assert stored.feed_bytes is not None
    assert stored.is_current is False


@respx.mock
def test_a_refused_edit_leaves_the_feed_on_the_air(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    assert create(api).status_code == 201
    feed = binding(db)
    put_it_on_the_air(db, feed)

    set_columns(monkeypatch, ("bus", "lat"))
    response = api.put("/published-feeds/vehicles", json=BODY, headers=auth())

    assert response.status_code == 422
    assert current_artifact(db, feed) is not None
    assert binding(db).revision == 1


@respx.mock
def test_an_edit_naming_an_unreadable_query_leaves_the_feed_on_the_air(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, REBOUND_COLUMNS)
    assert create(api).status_code == 201
    feed = binding(db)
    put_it_on_the_air(db, feed)

    query_is_unreadable(404)
    response = api.put("/published-feeds/vehicles", json=REBOUND, headers=auth())

    assert response.status_code == 422
    assert response.json()["error"]["id"] == "VEODYN_PUBLISHED_FEED_QUERY_UNREADABLE"
    assert current_artifact(db, feed) is not None
    assert binding(db).revision == 1
    assert binding(db).column_map == BODY["columnMap"]


@respx.mock
def test_a_refused_edit_by_a_non_admin_leaves_the_feed_on_the_air(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, REBOUND_COLUMNS)
    assert create(api).status_code == 201
    feed = binding(db)
    put_it_on_the_air(db, feed)

    as_user(MEMBER)
    assert api.put("/published-feeds/vehicles", json=REBOUND, headers=auth("mo")).status_code == 403
    assert api.delete("/published-feeds/vehicles", headers=auth("mo")).status_code == 403

    assert current_artifact(db, feed) is not None


@respx.mock
def test_deleting_a_binding_takes_the_feed_off_the_air(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    assert create(api).status_code == 201
    put_it_on_the_air(db, binding(db))

    assert api.delete("/published-feeds/vehicles", headers=auth()).status_code == 204

    assert create(api).status_code == 201
    assert current_artifact(db, binding(db)) is None
