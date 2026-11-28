from typing import Any

import httpx

from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.gbfs_serializer import serialize_gbfs
from veodyn_api.services.gbfs_validation import validate_gbfs_files
from veodyn_api.services.gtfs_rt_serializer import SerializationError
from veodyn_api.services.publish_engine import GbfsPublisher, Validate
from veodyn_api.services.published_feed_validator import (
    VALIDATE_TIMEOUT_SECONDS,
    ValidationOutcome,
    ValidatorUnavailable,
    validate_feed,
)
from veodyn_api.settings import Settings


def build_validate(settings: Settings) -> Validate:
    base_url = settings.feed_validator_url

    def validate(feed_bytes: bytes, static_gtfs_ref: str, previous_feed: bytes | None) -> ValidationOutcome:
        if not base_url:
            raise ValidatorUnavailable("no feed validator is configured for this deployment")
        with httpx.Client(timeout=VALIDATE_TIMEOUT_SECONDS) as client:
            return validate_feed(client, base_url, feed_bytes, static_gtfs_ref, previous_feed)

    return validate


def build_gbfs_publisher(settings: Settings) -> GbfsPublisher:
    origin = settings.feed_public_origin.rstrip("/")

    def serialize(rows: list[dict[str, Any]], feed: PublishedFeed, feed_timestamp: int) -> dict[str, Any]:
        if not origin:
            raise SerializationError(
                "no public feed origin is configured for this deployment (VEODYN_FEED_PUBLIC_ORIGIN), "
                "so a discovery document would name member files nothing can resolve"
            )
        if feed.system_info is None:
            raise SerializationError("this gbfs binding carries no system information")
        return serialize_gbfs(
            feed.entity,
            rows,
            feed.column_map,
            feed.system_info,
            feed.version,
            slug=feed.slug,
            origin=origin,
            feed_timestamp=feed_timestamp,
        )

    return GbfsPublisher(serialize=serialize, validate=validate_gbfs_files)
