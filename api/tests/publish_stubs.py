from typing import Any

from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from veodyn_api.models.publish_attempt import PublishAttempt
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.publish_engine import AttemptResult, Validate, current_artifact, run_attempt
from veodyn_api.services.published_feed_validator import Finding, ValidationOutcome

ROWS: list[dict[str, Any]] = [{"bus": "b1", "lat": 34.05, "lon": -118.25}]

UNSERIALIZABLE: list[dict[str, Any]] = [{"bus": "b1", "lat": None, "lon": -118.25}]

CLEAN = ValidationOutcome(findings=(), enabled_rules=("E003",))
ERRORED = ValidationOutcome(
    findings=(Finding("E003", "ERROR", "trip_id does not exist", "vehicle_id b1 trip_id GHOST", occurrence_count=1),),
    enabled_rules=("E003",),
)
WARNED = ValidationOutcome(
    findings=(Finding("W009", "WARNING", "schedule_relationship not populated", "trip_id t1", occurrence_count=1),),
    enabled_rules=("W009",),
)
UNCHECKED = ValidationOutcome(findings=(), enabled_rules=())


def make_feed(db: Session, **overrides: Any) -> PublishedFeed:
    fields: dict[str, Any] = {
        "org_slug": "acme",
        "slug": "vehicles",
        "revision": 1,
        "query_id": 42,
        "standard": "gtfs-rt",
        "version": "2.0",
        "entity": "vehicle_positions",
        "static_gtfs_ref": "https://example.org/gtfs.zip",
        "source_column": None,
        "column_map": {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"},
        "on_error": "block",
        "last_good_max_age_seconds": None,
        "visibility": "private",
        "created_by_user_id": 7,
    }
    fields.update(overrides)
    feed = PublishedFeed(**fields)
    db.add(feed)
    db.commit()
    return feed


GBFS_SYSTEM_INFO = {"system_id": "acme", "language": "en", "name": "Acme Bikes", "timezone": "UTC"}


def gbfs_feed(db: Session, **overrides: Any) -> PublishedFeed:
    fields: dict[str, Any] = {
        "slug": "bikes",
        "standard": "gbfs",
        "version": "2.3",
        "entity": "stations",
        "static_gtfs_ref": None,
        "system_info": GBFS_SYSTEM_INFO,
        "column_map": {"station_id": "sid", "name": "nm", "lat": "lat", "lon": "lon"},
    }
    fields.update(overrides)
    return make_feed(db, **fields)


def never_called(*args: Any, **kwargs: Any) -> ValidationOutcome:
    raise AssertionError("the gtfs-rt validator must not run for a gbfs feed")


def edit_binding(db: Session, feed: PublishedFeed, **changes: Any) -> PublishedFeed:
    for name, value in changes.items():
        setattr(feed, name, value)
    feed.revision += 1
    db.commit()
    return feed


def retire_binding(engine: Engine, feed: PublishedFeed, *, delete: bool) -> None:
    with Session(engine) as retiring:
        served = current_artifact(retiring, feed)
        if served is not None:
            served.is_current = False
        bound = retiring.get(PublishedFeed, (feed.org_slug, feed.slug))
        assert bound is not None
        if delete:
            retiring.delete(bound)
        else:
            bound.revision += 1
        retiring.commit()


def attempt_row(
    feed: PublishedFeed,
    *,
    decision: str = "published",
    feed_bytes: bytes | None = b"\x01",
    is_current: bool = True,
    query_result_id: int | None = 999,
    binding_revision: int | None = None,
    feed_timestamp: int | None = 1800,
) -> PublishAttempt:
    return PublishAttempt(
        org_slug=feed.org_slug,
        slug=feed.slug,
        binding_revision=feed.revision if binding_revision is None else binding_revision,
        query_result_id=query_result_id,
        decision=decision,
        reason="",
        feed_bytes=feed_bytes,
        feed_timestamp=feed_timestamp,
        findings=[],
        enabled_rules=["E003"],
        is_current=is_current,
    )


def returning(outcome: ValidationOutcome) -> Validate:
    def validate(feed_bytes: bytes, static_ref: str, previous: bytes | None) -> ValidationOutcome:
        return outcome

    return validate


def run(db: Session, feed: PublishedFeed, outcome: ValidationOutcome, result_id: int = 100) -> AttemptResult:
    return run_attempt(db, feed, ROWS, query_result_id=result_id, feed_timestamp=1700, validate=returning(outcome))


def attempts(db: Session) -> list[PublishAttempt]:
    return list(db.execute(select(PublishAttempt).order_by(PublishAttempt.attempt_id)).scalars())
