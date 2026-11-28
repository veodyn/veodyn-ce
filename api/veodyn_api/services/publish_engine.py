from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.publish_produce import (
    GbfsPublisher,
    Production,
    Refused,
    Validate,
    anything_is_registered_under,
    producer_for,
    unbuildable_reason,
)
from veodyn_api.services.publish_record import (
    AttemptResult,
    AttemptSource,
    a_header_timestamp_that_never_goes_backwards,
    clear_the_pointer,
    current_artifact,
    of_current_revision,
    previous_artifact_of_revision,
    published_high_water_mark,
    record,
    record_and_retire_if_the_binding_says_to,
)

__all__ = [
    "AttemptResult",
    "GbfsPublisher",
    "Validate",
    "a_header_timestamp_that_never_goes_backwards",
    "current_artifact",
    "previous_artifact_of_revision",
    "run_attempt",
]

_CURRENT_POINTER_INDEX = "uq_publish_attempt_current"

SUPERSEDED_REASON = "superseded by a concurrent publish for this feed"
BINDING_RETIRED_REASON = "the binding was retired while this attempt was running"


def run_attempt(
    db: Session,
    feed: PublishedFeed,
    rows: list[dict[str, Any]],
    query_result_id: int | None,
    feed_timestamp: int,
    validate: Validate,
    *,
    source_version: int | None = None,
    gbfs: GbfsPublisher | None = None,
) -> AttemptResult:
    version = query_result_id if source_version is None else source_version
    if version is None:
        raise ValueError("an attempt orders on a query result id or an explicit source version, and got neither")
    source = AttemptSource(version=version, query_result_id=query_result_id)

    if not anything_is_registered_under(feed.standard):
        reason = f"standard {feed.standard!r} is not supported yet"
        return record_and_retire_if_the_binding_says_to(db, feed, source, "failed", reason)
    producer = producer_for(feed.standard, feed.entity)
    if producer is None:
        reason = unbuildable_reason(feed.standard, feed.entity)
        return record_and_retire_if_the_binding_says_to(db, feed, source, "failed", reason)

    served = current_artifact(db, feed)
    previous = of_current_revision(served, feed)

    watermark = published_high_water_mark(db, feed)
    if watermark is not None and watermark >= version:
        return record(
            db,
            feed,
            source,
            "failed",
            f"source version {version} is not newer than the published {watermark}",
        )

    try:
        outcome, feed_bytes, feed_files = producer(
            Production(
                feed=feed,
                rows=rows,
                feed_timestamp=feed_timestamp,
                previous_artifact_of_this_revision=previous,
                validate=validate,
                gbfs=gbfs,
            )
        )
    except Refused as refusal:
        return record_and_retire_if_the_binding_says_to(db, feed, source, "failed", refusal.reason)

    if not outcome.enabled_rules:
        return record_and_retire_if_the_binding_says_to(
            db,
            feed,
            source,
            "failed",
            "validator reported no enabled rules, so the verdict covers nothing",
            outcome,
        )

    if outcome.has_error:
        return record_and_retire_if_the_binding_says_to(
            db,
            feed,
            source,
            "blocked",
            f"{len(outcome.errors)} conformance error(s)",
            outcome,
        )

    identity = (PublishedFeed.org_slug == feed.org_slug, PublishedFeed.slug == feed.slug)
    revision = db.execute(select(PublishedFeed.revision).where(*identity).with_for_update()).scalar_one_or_none()
    if revision != feed.revision:
        retired = "deleted" if revision is None else f"edited to revision {revision}"
        reason = f"{BINDING_RETIRED_REASON} ({retired})"
        return record(db, feed, source, "failed", reason)

    try:
        if served is not None:
            clear_the_pointer(db, served)

        return record(
            db,
            feed,
            source,
            "published",
            "",
            outcome,
            feed_bytes,
            feed_timestamp,
            feed_files=feed_files,
        )
    except IntegrityError as exc:
        if _CURRENT_POINTER_INDEX not in str(exc.orig):
            raise
        db.rollback()
        return record(db, feed, source, "failed", SUPERSEDED_REASON)
