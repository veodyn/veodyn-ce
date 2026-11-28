from typing import Any

import httpx
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import REDASH_TEST_URL, session_payload
from tests.fixture_objects import FIXTURE_KIND, SECOND_FIXTURE_KIND, Widget, make_widget
from veodyn_api.services import tags as tag_service

REDASH = REDASH_TEST_URL

JANE = session_payload(user_id=7, name="Jane Analyst", email="jane@x.org")
SAM = session_payload(user_id=9, name="Sam Other", email="sam@x.org")
JANE_ELSEWHERE = session_payload(user_id=7, name="Jane Analyst", email="jane@x.org", org_slug="other")

KIND = FIXTURE_KIND
SECOND_KIND = SECOND_FIXTURE_KIND
OBJECT_ID = "on-time-performance"
SECOND_OBJECT_ID = "q3-review"


def as_user(payload: dict[str, Any]) -> None:
    respx.get(f"{REDASH}/api/session").mock(return_value=httpx.Response(200, json=payload))


def auth(cookie: str = "jane") -> dict[str, str]:
    return {"cookie": f"session={cookie}"}


def make_object(db: Session, object_id: str = OBJECT_ID, *, owner_user_id: int = 7) -> Widget:
    return make_widget(db, object_id=object_id, owner_user_id=owner_user_id)


def owned_object(db: Session, object_id: str = OBJECT_ID) -> Widget:
    as_user(JANE)
    return make_object(db, object_id)


def put_tags(api: TestClient, kind: str, object_id: str, tags: list[str], cookie: str = "jane") -> httpx.Response:
    response: httpx.Response = api.put(f"/tags/{kind}/{object_id}", json={"tags": tags}, headers=auth(cookie))
    return response


def vocabulary(api: TestClient, cookie: str = "jane") -> list[dict[str, Any]]:
    response = api.get("/tags", headers=auth(cookie))
    assert response.status_code == 200
    return list(response.json())


def object_tags(db: Session, object_id: str = OBJECT_ID, org_slug: str = "default") -> list[str]:
    return list(tag_service.tags_for(db, org_slug, KIND, object_id))
