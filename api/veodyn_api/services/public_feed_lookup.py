from typing import TypeGuard

from sqlalchemy import select
from sqlalchemy.orm import Session

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.models.publish_attempt import PublishAttempt
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.publish_engine import current_artifact
from veodyn_api.services.published_feed_token_registry import resolve_feed_for_token

Artifact = tuple[PublishedFeed, PublishAttempt]


def not_found(slug: str) -> ApiError:
    return ApiError(ErrorId.PUBLIC_FEED_NOT_FOUND, f"no public feed at {slug!r}", status_code=404)


def _servable(artifact: PublishAttempt | None) -> TypeGuard[PublishAttempt]:
    return artifact is not None and not (artifact.feed_bytes is None and artifact.feed_files is None)


def public_artifact(db: Session, slug: str) -> Artifact | None:
    rows = list(
        db.execute(
            select(PublishedFeed, PublishAttempt)
            .outerjoin(
                PublishAttempt,
                (PublishedFeed.org_slug == PublishAttempt.org_slug)
                & (PublishedFeed.slug == PublishAttempt.slug)
                & PublishAttempt.is_current.is_(True),
            )
            .where(
                PublishedFeed.slug == slug,
                PublishedFeed.visibility == "public",
            )
            .limit(2)
        )
    )
    if len(rows) != 1:
        return None

    feed, artifact = rows[0]
    return (feed, artifact) if _servable(artifact) else None


def token_artifact(db: Session, slug: str, token: str) -> Artifact | None:
    feed = resolve_feed_for_token(db, slug, token)
    if feed is None or feed.slug != slug:
        return None
    artifact = current_artifact(db, feed)
    return (feed, artifact) if _servable(artifact) else None


def served(db: Session, slug: str, token: str | None) -> Artifact:
    found = public_artifact(db, slug)
    if found is None and token is not None:
        found = token_artifact(db, slug, token)
    if found is None:
        raise not_found(slug)
    return found
