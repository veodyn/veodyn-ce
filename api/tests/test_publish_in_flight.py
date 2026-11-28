from typing import Any

from sqlalchemy import Engine, event
from sqlalchemy.orm import Session

from tests.publish_stubs import CLEAN, ROWS, attempt_row, attempts, make_feed, retire_binding, run
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.publish_engine import (
    BINDING_RETIRED_REASON,
    SUPERSEDED_REASON,
    Validate,
    current_artifact,
    run_attempt,
)
from veodyn_api.services.published_feed_validator import ValidationOutcome


def _racing(engine: Engine, feed: PublishedFeed, *, over: bool) -> ValidationOutcome:
    with Session(engine) as winner:
        if over:
            existing = current_artifact(winner, feed)
            assert existing is not None
            existing.is_current = False
            winner.flush()
        winner.add(attempt_row(feed, query_result_id=300))
        winner.commit()
    return CLEAN


def test_a_concurrent_publish_records_the_loser_rather_than_raising(db: Session, engine: Engine) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    def validate_then_race(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        return _racing(engine, feed, over=True)

    result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1700, validate=validate_then_race)

    assert result.decision == "failed"
    assert result.reason == SUPERSEDED_REASON
    assert [(a.query_result_id, a.is_current) for a in attempts(db)] == [(100, False), (300, True), (200, False)]


def test_a_concurrent_first_publish_records_the_loser_rather_than_raising(db: Session, engine: Engine) -> None:
    feed = make_feed(db)

    def validate_then_race(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        return _racing(engine, feed, over=False)

    result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1700, validate=validate_then_race)

    assert result.decision == "failed"
    assert result.reason == SUPERSEDED_REASON
    assert [(a.query_result_id, a.is_current) for a in attempts(db)] == [(300, True), (200, False)]


def test_the_loser_of_a_race_stores_no_bytes(db: Session, engine: Engine) -> None:
    feed = make_feed(db)

    def validate_then_race(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        return _racing(engine, feed, over=False)

    run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1700, validate=validate_then_race)

    loser = attempts(db)[-1]
    assert loser.decision == "failed"
    assert loser.feed_bytes is None


def _retiring(engine: Engine, feed: PublishedFeed, *, delete: bool) -> Validate:
    def validate(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        retire_binding(engine, feed, delete=delete)
        return CLEAN

    return validate


def test_a_binding_deleted_mid_attempt_is_not_put_back_on_air(db: Session, engine: Engine) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    validate = _retiring(engine, feed, delete=True)

    result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=validate)

    assert result.decision == "failed"
    assert result.reason == f"{BINDING_RETIRED_REASON} (deleted)"
    assert current_artifact(db, feed) is None
    assert [a.decision for a in attempts(db)] == ["published", "failed"]


def test_a_binding_edited_mid_attempt_is_not_republished_from_the_old_mapping(db: Session, engine: Engine) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    validate = _retiring(engine, feed, delete=False)

    result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=validate)

    assert result.decision == "failed"
    assert result.reason == f"{BINDING_RETIRED_REASON} (edited to revision 2)"
    assert current_artifact(db, feed) is None


def test_the_refused_attempt_is_recorded_under_the_revision_it_ran_under(db: Session, engine: Engine) -> None:
    feed = make_feed(db)
    validate = _retiring(engine, feed, delete=False)

    run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=validate)

    refused = attempts(db)[-1]
    assert (refused.binding_revision, refused.feed_bytes, refused.is_current) == (1, None, False)


def test_an_untouched_binding_still_publishes(db: Session, engine: Engine) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    def validate_then_look(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        with Session(engine) as bystander:
            assert current_artifact(bystander, feed) is not None
        return CLEAN

    result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=validate_then_look)

    assert result.decision == "published"
    published = current_artifact(db, feed)
    assert published is not None
    assert (published.query_result_id, published.binding_revision) == (200, 1)


def test_the_binding_is_locked_after_the_verdict_and_held_across_the_pointer_move(db: Session, engine: Engine) -> None:
    emitted: list[str] = []

    def record(conn: Any, cursor: Any, statement: str, parameters: Any, context: Any, many: Any) -> None:
        emitted.append(" ".join(statement.split()))

    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    answered_at: list[int] = []

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        answered_at.append(len(emitted))
        return CLEAN

    event.listen(engine, "before_cursor_execute", record)
    try:
        result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=spy)
    finally:
        event.remove(engine, "before_cursor_execute", record)

    assert result.decision == "published"
    locks = [i for i, sql in enumerate(emitted) if "FROM published_feed" in sql and "FOR UPDATE" in sql]
    clears = [i for i, sql in enumerate(emitted) if sql.startswith("UPDATE publish_attempt")]
    inserts = [i for i, sql in enumerate(emitted) if sql.startswith("INSERT INTO publish_attempt")]
    assert len(locks) == 1
    assert answered_at[0] <= locks[0] < clears[0] < inserts[0]
