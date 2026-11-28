from collections.abc import Iterator

import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.tag_stubs import (
    JANE,
    KIND,
    OBJECT_ID,
    SECOND_KIND,
    SECOND_OBJECT_ID,
    as_user,
    make_object,
    object_tags,
    put_tags,
    vocabulary,
)
from veodyn_api.models import TagAssignment
from veodyn_api.services.tag_rules import normalize_all


@pytest.fixture(autouse=True)
def _kinds(fixture_kind: str) -> Iterator[None]:
    yield


def two_objects(db: Session) -> None:
    make_object(db, OBJECT_ID)
    make_object(db, SECOND_OBJECT_ID)


@respx.mock
def test_the_vocabulary_sums_one_tag_across_kinds(api: TestClient, db: Session) -> None:
    as_user(JANE)
    two_objects(db)
    put_tags(api, KIND, OBJECT_ID, ["rail", "ridership"])
    put_tags(api, SECOND_KIND, SECOND_OBJECT_ID, ["rail"])

    assert vocabulary(api) == [
        {"name": "rail", "count": 2},
        {"name": "ridership", "count": 1},
    ]


@respx.mock
def test_the_vocabulary_hides_reserved_tags_that_are_already_stored(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    put_tags(api, KIND, OBJECT_ID, ["rail"])
    db.add(TagAssignment(org_slug="default", object_type=KIND, object_id=OBJECT_ID, tag="domain:transit"))
    db.commit()

    assert vocabulary(api) == [{"name": "rail", "count": 1}]


@respx.mock
def test_the_vocabulary_is_ordered_by_use_then_by_name(api: TestClient, db: Session) -> None:
    as_user(JANE)
    two_objects(db)
    put_tags(api, KIND, OBJECT_ID, ["alpha", "rail"])
    put_tags(api, SECOND_KIND, SECOND_OBJECT_ID, ["rail", "zulu"])

    assert [entry["name"] for entry in vocabulary(api)] == ["rail", "alpha", "zulu"]


def test_the_set_to_store_is_sorted_deduped_and_stripped_of_blanks() -> None:
    assert normalize_all(["  Zebra ", "alpha", "ZEBRA", "", "  ", "On   Time"]) == ["alpha", "on time", "zebra"]


@respx.mock
def test_a_tag_written_outside_the_endpoint_still_reads_back(api: TestClient, db: Session) -> None:
    as_user(JANE)
    make_object(db)
    for tag in ("zebra", "mango", "alpha"):
        db.add(TagAssignment(org_slug="default", object_type=KIND, object_id=OBJECT_ID, tag=tag))
    db.commit()

    assert object_tags(db) == ["alpha", "mango", "zebra"]
