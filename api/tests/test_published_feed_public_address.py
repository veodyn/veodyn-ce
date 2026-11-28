from typing import Any

import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.publish_stubs import make_feed
from tests.published_feed_route_stubs import ADMIN, BODY, BOUND_COLUMNS, ORG, as_user, create, set_columns
from veodyn_api.models.published_feed import PublishedFeed


@respx.mock
def test_claiming_another_orgs_public_address_is_a_409_not_a_500(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_feed(db, org_slug="someone-else", slug="taken", visibility="public")
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    response = create(api, {**BODY, "slug": "taken", "visibility": "public"})

    assert response.status_code == 409
    payload: dict[str, Any] = response.json()
    assert payload["error"]["id"] == "VEODYN_PUBLISHED_FEED_PUBLIC_ADDRESS_TAKEN"
    assert db.get(PublishedFeed, (ORG, "taken")) is None


@respx.mock
def test_the_refusal_does_not_name_the_org_that_holds_the_address(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_feed(db, org_slug="secret-competitor", slug="taken", visibility="public")
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    response = create(api, {**BODY, "slug": "taken", "visibility": "public"})

    message = response.json()["error"]["message"]
    assert "taken" in message
    assert "secret-competitor" not in message


@respx.mock
def test_the_same_slug_is_free_while_the_other_orgs_feed_is_private(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_feed(db, org_slug="someone-else", slug="taken", visibility="private")
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)

    response = create(api, {**BODY, "slug": "taken", "visibility": "public"})

    assert response.status_code == 201


@respx.mock
def test_going_public_onto_a_taken_address_is_refused_on_edit_too(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_feed(db, org_slug="someone-else", slug="taken", visibility="public")
    as_user(ADMIN)
    set_columns(monkeypatch, BOUND_COLUMNS)
    assert create(api, {**BODY, "slug": "taken", "visibility": "private"}).status_code == 201

    response = api.put(
        "/published-feeds/taken",
        json={**BODY, "slug": "taken", "visibility": "public"},
        headers={"cookie": "session=ada"},
    )

    assert response.status_code == 409
    assert response.json()["error"]["id"] == "VEODYN_PUBLISHED_FEED_PUBLIC_ADDRESS_TAKEN"
    feed = db.get(PublishedFeed, (ORG, "taken"))
    assert feed is not None
    assert feed.visibility == "private"
