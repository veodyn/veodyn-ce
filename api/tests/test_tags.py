from collections.abc import Iterator

import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.tag_stubs import (
    JANE,
    JANE_ELSEWHERE,
    KIND,
    OBJECT_ID,
    SAM,
    as_user,
    make_object,
    object_tags,
    owned_object,
    put_tags,
    vocabulary,
)
from veodyn_api.services import tags as tag_service
from veodyn_api.services.tag_rules import MAX_TAG_LENGTH, MAX_TAGS_PER_OBJECT


@pytest.fixture(autouse=True)
def _kind(fixture_kind: str) -> Iterator[None]:
    yield


@respx.mock
def test_a_second_put_replaces_the_set_rather_than_adding_to_it(api: TestClient, db: Session) -> None:
    owned_object(db)
    assert put_tags(api, KIND, OBJECT_ID, ["rail", "ridership"]).json() == {"tags": ["rail", "ridership"]}

    second = put_tags(api, KIND, OBJECT_ID, ["bus"])

    assert second.json() == {"tags": ["bus"]}
    assert object_tags(db) == ["bus"]
    assert [entry["name"] for entry in vocabulary(api)] == ["bus"]


@respx.mock
def test_an_empty_set_clears_every_tag(api: TestClient, db: Session) -> None:
    owned_object(db)
    put_tags(api, KIND, OBJECT_ID, ["rail"])

    assert put_tags(api, KIND, OBJECT_ID, []).json() == {"tags": []}
    assert object_tags(db) == []
    assert vocabulary(api) == []


@respx.mock
def test_a_reserved_domain_tag_is_refused_by_name_and_nothing_is_written(api: TestClient, db: Session) -> None:
    owned_object(db)
    put_tags(api, KIND, OBJECT_ID, ["rail"])

    refused = put_tags(api, KIND, OBJECT_ID, ["bus", "domain:transit"])

    assert refused.status_code == 422
    assert refused.json()["error"]["id"] == "VEODYN_TAG_PREFIX_RESERVED"
    assert "domain:transit" in refused.json()["error"]["message"]
    assert object_tags(db) == ["rail"]


@respx.mock
def test_the_reserved_prefix_is_judged_after_normalization(api: TestClient, db: Session) -> None:
    owned_object(db)
    refused = put_tags(api, KIND, OBJECT_ID, ["  DOMAIN:Transit "])

    assert refused.status_code == 422
    assert refused.json()["error"]["id"] == "VEODYN_TAG_PREFIX_RESERVED"
    assert object_tags(db) == []


@respx.mock
def test_the_body_refusals_are_three_causes_and_not_one(api: TestClient, db: Session) -> None:
    owned_object(db)

    causes = [
        put_tags(api, KIND, OBJECT_ID, ["x" * (MAX_TAG_LENGTH + 1)]),
        put_tags(api, KIND, OBJECT_ID, [f"tag-{n}" for n in range(MAX_TAGS_PER_OBJECT + 1)]),
        put_tags(api, KIND, OBJECT_ID, ["domain:transit"]),
    ]

    assert [refused.status_code for refused in causes] == [422, 422, 422]
    assert [refused.json()["error"]["id"] for refused in causes] == [
        "VEODYN_TAG_TOO_LONG",
        "VEODYN_TOO_MANY_TAGS",
        "VEODYN_TAG_PREFIX_RESERVED",
    ]
    assert all("message" in refused.json()["error"] for refused in causes)
    assert object_tags(db) == []


@respx.mock
def test_a_tag_exactly_at_the_length_cap_is_stored(api: TestClient, db: Session) -> None:
    owned_object(db)
    at_the_cap = "x" * MAX_TAG_LENGTH

    assert put_tags(api, KIND, OBJECT_ID, [at_the_cap]).json() == {"tags": [at_the_cap]}
    assert put_tags(api, KIND, OBJECT_ID, [at_the_cap + "x"]).status_code == 422
    assert object_tags(db) == [at_the_cap]


@respx.mock
def test_a_padded_tag_is_measured_after_normalization(api: TestClient, db: Session) -> None:
    owned_object(db)
    padded = "  " + "x" * MAX_TAG_LENGTH + "  "

    assert put_tags(api, KIND, OBJECT_ID, [padded]).json() == {"tags": ["x" * MAX_TAG_LENGTH]}


@respx.mock
def test_exactly_the_maximum_number_of_tags_is_stored(api: TestClient, db: Session) -> None:
    owned_object(db)
    at_the_cap = [f"tag-{n:03d}" for n in range(MAX_TAGS_PER_OBJECT)]

    assert put_tags(api, KIND, OBJECT_ID, at_the_cap).json() == {"tags": at_the_cap}
    assert put_tags(api, KIND, OBJECT_ID, [*at_the_cap, "one-too-many"]).status_code == 422
    assert object_tags(db) == at_the_cap


@respx.mock
def test_two_spellings_of_one_tag_become_one_row(api: TestClient, db: Session) -> None:
    owned_object(db)
    stored = put_tags(api, KIND, OBJECT_ID, ["  Rail  ", "rail", "On   Time", "on time"])

    assert stored.json() == {"tags": ["on time", "rail"]}
    assert vocabulary(api) == [{"name": "on time", "count": 1}, {"name": "rail", "count": 1}]


@respx.mock
def test_a_tag_that_normalizes_to_nothing_is_dropped(api: TestClient, db: Session) -> None:
    owned_object(db)
    assert put_tags(api, KIND, OBJECT_ID, ["rail", "", "   ", "\t\n"]).json() == {"tags": ["rail"]}


@respx.mock
def test_tagging_something_that_does_not_exist_is_a_404(api: TestClient) -> None:
    as_user(JANE)

    missing = put_tags(api, KIND, "no-such-object", ["rail"])

    assert missing.status_code == 404
    assert missing.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"
    assert vocabulary(api) == []


@respx.mock
def test_tags_do_not_cross_orgs(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    put_tags(api, KIND, OBJECT_ID, ["rail"])

    as_user(JANE_ELSEWHERE)
    assert vocabulary(api, "jane-other") == []
    assert put_tags(api, KIND, OBJECT_ID, ["bus"], "jane-other").status_code == 404

    as_user(JANE)
    assert object_tags(db) == ["rail"]


@respx.mock
def test_deleting_the_object_takes_its_tags_with_it(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    put_tags(api, KIND, OBJECT_ID, ["rail"])

    tag_service.forget_object(db, "default", KIND, OBJECT_ID)
    db.commit()

    assert vocabulary(api) == []
    assert object_tags(db) == []


@respx.mock
def test_only_the_owner_or_an_admin_may_tag_an_object(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)

    as_user(SAM)
    refused = put_tags(api, KIND, OBJECT_ID, ["rail"], "sam")

    assert refused.status_code == 403
    assert refused.json()["error"]["id"] == "VEODYN_FORBIDDEN"
    assert object_tags(db) == []


def test_tagging_needs_a_credential(api: TestClient) -> None:
    assert api.get("/tags").status_code == 401
    assert api.put(f"/tags/{KIND}/anything", json={"tags": []}).status_code == 401


@respx.mock
def test_an_unknown_object_type_is_refused_by_the_route(api: TestClient) -> None:
    as_user(JANE)

    refused = put_tags(api, "dashboard", "1", ["rail"])

    assert refused.status_code == 404
    assert refused.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"
    assert vocabulary(api) == []


@respx.mock
def test_a_kind_the_pack_owns_is_not_taggable_in_a_community_build(api: TestClient) -> None:
    as_user(JANE)

    for kind in ("kpi", "report"):
        refused = put_tags(api, kind, "anything", ["rail"])

        assert refused.status_code == 404
        assert refused.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"
