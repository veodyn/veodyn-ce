from sqlalchemy.orm import Session

from tests.publish_stubs import CLEAN, ERRORED, ROWS, UNCHECKED, UNSERIALIZABLE, WARNED, attempts, make_feed, run
from veodyn_api.services.publish_engine import current_artifact, run_attempt
from veodyn_api.services.published_feed_validator import ValidationOutcome, ValidatorUnavailable


def test_a_clean_feed_publishes(db: Session) -> None:
    result = run(db, make_feed(db), CLEAN)

    assert result.decision == "published"
    assert result.findings == ()


def test_an_error_blocks(db: Session) -> None:
    result = run(db, make_feed(db), ERRORED)

    assert result.decision == "blocked"
    assert result.findings[0].rule_id == "E003"


def test_warnings_alone_publish(db: Session) -> None:
    result = run(db, make_feed(db), WARNED)

    assert result.decision == "published"
    assert result.findings[0].severity == "WARNING"


def test_a_validator_outage_fails_and_does_not_publish(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    def unavailable(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        raise ValidatorUnavailable("refused")

    result = run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=unavailable)

    assert result.decision == "failed"
    assert "refused" in result.reason
    published = current_artifact(db, feed)
    assert published is not None
    assert published.query_result_id == 100


def test_a_blocked_attempt_does_not_move_the_pointer(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    run(db, feed, ERRORED, result_id=200)

    published = current_artifact(db, feed)
    assert published is not None
    assert published.query_result_id == 100


def test_a_first_attempt_that_blocks_publishes_nothing_at_all(db: Session) -> None:
    feed = make_feed(db)

    run(db, feed, ERRORED)

    assert current_artifact(db, feed) is None


def test_a_serialization_failure_never_reaches_the_validator(db: Session) -> None:
    feed = make_feed(db)
    called: list[tuple[bytes, str, bytes | None]] = []

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        called.append((feed_bytes, static_ref, previous))
        return CLEAN

    result = run_attempt(db, feed, UNSERIALIZABLE, query_result_id=100, feed_timestamp=1700, validate=spy)

    assert result.decision == "failed"
    assert called == []
    assert "latitude" in result.reason


def test_an_unsupported_entity_never_reaches_the_validator(db: Session) -> None:
    feed = make_feed(db, entity="trip_updates")
    called: list[str] = []

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        called.append(static_ref)
        return CLEAN

    result = run_attempt(db, feed, ROWS, query_result_id=100, feed_timestamp=1700, validate=spy)

    assert result.decision == "failed"
    assert "trip_updates" in result.reason
    assert called == []


def test_an_older_result_never_regresses_the_pointer(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=200)

    result = run(db, feed, CLEAN, result_id=100)

    assert result.decision == "failed"
    assert "not newer" in result.reason
    published = current_artifact(db, feed)
    assert published is not None
    assert published.query_result_id == 200


def test_the_same_result_twice_is_refused(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=200)

    assert run(db, feed, CLEAN, result_id=200).decision == "failed"


def test_a_newer_result_moves_the_pointer_off_the_old_artifact(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    run(db, feed, CLEAN, result_id=200)

    published = current_artifact(db, feed)
    assert published is not None
    assert published.query_result_id == 200
    assert [attempt.is_current for attempt in attempts(db)] == [False, True]


def test_the_previous_published_feed_is_offered_to_the_validator(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)
    seen: dict[str, bytes | None] = {}

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        seen["previous"] = previous
        return CLEAN

    run_attempt(db, feed, ROWS, query_result_id=200, feed_timestamp=1800, validate=spy)

    assert seen["previous"] is not None
    assert seen["previous"] == attempts(db)[0].feed_bytes


def test_a_first_attempt_is_offered_no_previous_feed(db: Session) -> None:
    seen: dict[str, bytes | None] = {"previous": b"sentinel"}

    def spy(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        seen["previous"] = previous
        return CLEAN

    run_attempt(db, make_feed(db), ROWS, query_result_id=100, feed_timestamp=1700, validate=spy)

    assert seen["previous"] is None


def test_a_verdict_from_zero_rules_does_not_publish(db: Session) -> None:
    feed = make_feed(db)

    result = run(db, feed, UNCHECKED)

    assert result.decision == "failed"
    assert "no enabled rules" in result.reason
    assert current_artifact(db, feed) is None


def test_a_verdict_from_zero_rules_does_not_move_a_pointer_that_is_already_up(db: Session) -> None:
    feed = make_feed(db)
    run(db, feed, CLEAN, result_id=100)

    assert run(db, feed, UNCHECKED, result_id=200).decision == "failed"
    published = current_artifact(db, feed)
    assert published is not None
    assert published.query_result_id == 100


def test_findings_from_zero_rules_are_refused_rather_than_blocked(db: Session) -> None:
    contradictory = ValidationOutcome(findings=ERRORED.findings, enabled_rules=())

    result = run(db, make_feed(db), contradictory)

    assert result.decision == "failed"
    assert "no enabled rules" in result.reason
