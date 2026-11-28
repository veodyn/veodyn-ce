import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from tests.publish_stubs import (
    CLEAN,
    ERRORED,
    ROWS,
    UNSERIALIZABLE,
    attempt_row,
    attempts,
    edit_binding,
    make_feed,
    returning,
    run,
)
from veodyn_api.services.publish_engine import current_artifact, run_attempt
from veodyn_api.services.published_feed_validator import ValidationOutcome


def test_a_blocked_attempt_is_recorded_with_its_findings(db: Session) -> None:
    run(db, make_feed(db), ERRORED)

    stored = attempts(db)[0]
    assert stored.decision == "blocked"
    assert stored.findings[0]["ruleId"] == "E003"
    assert stored.findings[0]["locator"] == "vehicle_id b1 trip_id GHOST"
    assert stored.enabled_rules == ["E003"]


def test_only_a_published_attempt_stores_bytes(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, ERRORED, result_id=100)
    run_attempt(db, feed, UNSERIALIZABLE, query_result_id=200, feed_timestamp=1700, validate=returning(CLEAN))
    run(db, feed, CLEAN, result_id=300)

    stored = attempts(db)
    assert [attempt.decision for attempt in stored] == ["blocked", "failed", "published"]
    assert [attempt.feed_bytes is None for attempt in stored] == [True, True, False]


def test_bytes_on_a_blocked_row_are_refused_by_the_database(db: Session) -> None:
    feed = make_feed(db)

    db.add(attempt_row(feed, decision="blocked", is_current=False))
    with pytest.raises(IntegrityError):
        db.commit()


def test_two_current_attempts_for_one_feed_are_refused(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    db.add(attempt_row(feed))
    with pytest.raises(IntegrityError):
        db.commit()


def test_many_non_current_attempts_for_one_feed_coexist(db: Session) -> None:
    feed = make_feed(db)
    for result_id in (100, 200, 300):
        run(db, feed, ERRORED, result_id=result_id)

    assert [attempt.decision for attempt in attempts(db)] == ["blocked", "blocked", "blocked"]


def test_the_same_slug_in_two_orgs_publishes_independently(db: Session) -> None:
    acme = make_feed(db)
    other = make_feed(db, org_slug="other")

    run(db, acme, CLEAN, result_id=100)
    run(db, other, CLEAN, result_id=100)

    assert [(a.org_slug, a.is_current) for a in attempts(db)] == [("acme", True), ("other", True)]


def test_a_publish_clears_the_pointer_left_by_an_older_revision(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    edit_binding(db, feed, query_id=99)

    result = run(db, feed, CLEAN, result_id=300)

    assert result.decision == "published"
    assert [(a.binding_revision, a.is_current) for a in attempts(db)] == [(1, False), (2, True)]


def test_an_artifact_of_an_older_revision_is_not_offered_as_the_previous_feed(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    edit_binding(db, feed, column_map={"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"})
    seen: dict[str, bytes | None] = {"previous": b"sentinel"}

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        seen["previous"] = previous
        return CLEAN

    run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=spy)

    assert seen["previous"] is None
    assert current_artifact(db, feed) is not None


def test_the_previous_feed_is_offered_again_once_this_revision_has_published(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    edit_binding(db, feed, query_id=99)
    run(db, feed, CLEAN, result_id=200)
    seen: dict[str, bytes | None] = {}

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        seen["previous"] = previous
        return CLEAN

    run_attempt(db, feed, ROWS, query_result_id=300, feed_timestamp=1900, validate=spy)

    assert seen["previous"] == attempts(db)[1].feed_bytes


def test_a_lower_result_id_from_a_new_lineage_is_not_stale(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=900)
    edit_binding(db, feed, query_id=99)

    result = run(db, feed, CLEAN, result_id=100)

    assert result.decision == "published"
    published = current_artifact(db, feed)
    assert published is not None
    assert (published.binding_revision, published.query_result_id) == (2, 100)


def test_staleness_still_refuses_an_older_result_within_one_revision(db: Session) -> None:
    feed = make_feed(db)
    edit_binding(db, feed, query_id=99)
    run(db, feed, CLEAN, result_id=900)

    result = run(db, feed, CLEAN, result_id=100)

    assert result.decision == "failed"
    assert "not newer" in result.reason
