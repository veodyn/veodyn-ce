from collections.abc import Iterator
from typing import Any

import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import REDASH_TEST_URL, session_payload
from tests.fixture_objects import FIXTURE_KIND, SECOND_FIXTURE_KIND, make_widget
from veodyn_api.services import favorites as favorite_service

REDASH = REDASH_TEST_URL

JANE = session_payload(user_id=7, name="Jane Analyst", email="jane@x.org")
SAM = session_payload(user_id=9, name="Sam Other", email="sam@x.org")
JANE_ELSEWHERE = session_payload(user_id=7, name="Jane Analyst", email="jane@x.org", org_slug="other")

KIND = FIXTURE_KIND
SECOND_KIND = SECOND_FIXTURE_KIND
OBJECT_ID = "on-time-performance"
SECOND_OBJECT_ID = "q3-review"

EMPTY: dict[str, list[str]] = {KIND: [], SECOND_KIND: []}


@pytest.fixture(autouse=True)
def _kinds(fixture_kind: str) -> Iterator[None]:
    yield


def as_user(payload: dict[str, Any]) -> None:
    respx.get(f"{REDASH}/api/session").mock(return_value=httpx.Response(200, json=payload))


def auth(cookie: str = "jane") -> dict[str, str]:
    return {"cookie": f"session={cookie}"}


def make_object(db: Session, object_id: str = OBJECT_ID) -> None:
    make_widget(db, object_id=object_id)


def favorites(api: TestClient, cookie: str = "jane") -> dict[str, list[str]]:
    response = api.get("/favorites", headers=auth(cookie))
    assert response.status_code == 200
    return dict(response.json())


def sam_favorites(api: TestClient) -> dict[str, list[str]]:
    return favorites(api, "sam")


def elsewhere_favorites(api: TestClient) -> dict[str, list[str]]:
    return favorites(api, "jane-other")


@respx.mock
def test_a_star_is_added_read_back_and_removed(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)

    assert favorites(api) == EMPTY

    assert api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth()).status_code == 204
    assert favorites(api) == {KIND: [OBJECT_ID], SECOND_KIND: []}

    assert api.delete(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth()).status_code == 204
    assert favorites(api) == EMPTY


@respx.mock
def test_both_kinds_are_kept_apart(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    make_object(db, SECOND_OBJECT_ID)

    api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth())
    api.post(f"/favorites/{SECOND_KIND}/{SECOND_OBJECT_ID}", headers=auth())

    assert favorites(api) == {KIND: [OBJECT_ID], SECOND_KIND: [SECOND_OBJECT_ID]}


@respx.mock
def test_pressing_the_same_star_twice_is_the_same_state(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)

    assert api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth()).status_code == 204
    assert api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth()).status_code == 204

    assert favorites(api)[KIND] == [OBJECT_ID]


@respx.mock
def test_unstarring_something_never_starred_is_not_an_error(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)

    assert api.delete(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth()).status_code == 204


@respx.mock
def test_a_star_cannot_be_hung_on_an_id_that_does_not_exist(api: TestClient) -> None:
    as_user(JANE)

    response = api.post(f"/favorites/{KIND}/no-such-object", headers=auth())

    assert response.status_code == 404
    assert favorites(api)[KIND] == []


@respx.mock
def test_a_star_belongs_to_the_person_not_the_org(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth())

    as_user(SAM)
    assert sam_favorites(api)[KIND] == []

    api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth("sam"))
    assert sam_favorites(api)[KIND] == [OBJECT_ID]

    api.delete(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth("sam"))
    assert sam_favorites(api)[KIND] == []
    as_user(JANE)
    assert favorites(api)[KIND] == [OBJECT_ID]


@respx.mock
def test_a_star_does_not_cross_orgs(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth())

    as_user(JANE_ELSEWHERE)
    assert elsewhere_favorites(api)[KIND] == []


@respx.mock
def test_deleting_the_object_takes_every_star_with_it(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    api.post(f"/favorites/{KIND}/{OBJECT_ID}", headers=auth())

    favorite_service.forget_object(db, "default", KIND, OBJECT_ID)
    db.commit()

    assert favorites(api)[KIND] == []


def test_favorites_need_a_credential(api: TestClient) -> None:
    assert api.get("/favorites").status_code == 401
    assert api.post(f"/favorites/{KIND}/anything").status_code == 401
    assert api.delete(f"/favorites/{KIND}/anything").status_code == 401


@respx.mock
def test_an_unknown_object_type_is_refused_by_the_route(api: TestClient) -> None:
    as_user(JANE)

    refused = api.post("/favorites/dashboard/1", headers=auth())

    assert refused.status_code == 404
    assert refused.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"
    assert api.get("/favorites", headers=auth()).json() == EMPTY


@respx.mock
def test_a_community_build_has_no_kpi_or_report_key_to_star(api: TestClient) -> None:
    as_user(JANE)

    listed = api.get("/favorites", headers=auth()).json()

    assert "kpi" not in listed
    assert "report" not in listed
    for kind in ("kpi", "report"):
        assert api.post(f"/favorites/{kind}/anything", headers=auth()).status_code == 404
