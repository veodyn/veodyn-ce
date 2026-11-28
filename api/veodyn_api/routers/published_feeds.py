from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from veodyn_api.auth import Identity, get_redash_client, require_identity
from veodyn_api.db import get_db
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.schemas.published_feed import PublishedFeedIn, PublishedFeedOut
from veodyn_api.services.ai_grounding import query_result_columns
from veodyn_api.services.publish_produce import needs_for
from veodyn_api.services.published_feed_binding_checks import check_column_map
from veodyn_api.services.published_feed_lifecycle import take_the_feed_off_the_air
from veodyn_api.services.published_feed_query_check import require_a_readable_query
from veodyn_api.services.redash import RedashClient
from veodyn_api.settings import Settings, get_settings

router = APIRouter(prefix="/published-feeds", tags=["published-feeds"])

IdentityDep = Annotated[Identity, Depends(require_identity)]
DbDep = Annotated[Session, Depends(get_db)]
RedashDep = Annotated[RedashClient, Depends(get_redash_client)]
SettingsDep = Annotated[Settings, Depends(get_settings)]

UNKNOWN_STATE = "unknown"

NOTHING_TO_CHECK = "ok"

PUBLIC_SLUG_INDEX = "uq_published_feed_public_slug"


def _public_address_taken(clash: IntegrityError) -> bool:
    constraint = getattr(getattr(clash.orig, "diag", None), "constraint_name", None)
    return constraint == PUBLIC_SLUG_INDEX


def _public_address_conflict(slug: str, clash: IntegrityError) -> ApiError:
    return ApiError(
        ErrorId.PUBLISHED_FEED_PUBLIC_ADDRESS_TAKEN,
        f"the public address {slug!r} is already claimed; a public feed's address is shared across the instance, "
        "so choose a different slug or keep this feed private",
        status_code=409,
    )


def require_admin(identity: Identity) -> None:
    if not identity.is_admin:
        raise ApiError(ErrorId.FORBIDDEN, "publishing a feed requires an administrator", status_code=403)


def load_feed(db: Session, org_slug: str, slug: str) -> PublishedFeed:
    feed = db.get(PublishedFeed, (org_slug, slug))
    if feed is None:
        raise ApiError(ErrorId.PUBLISHED_FEED_NOT_FOUND, f"no feed published at {slug!r}", status_code=404)
    return feed


def _out(feed: PublishedFeed, binding_state: str) -> PublishedFeedOut:
    return PublishedFeedOut(
        slug=feed.slug,
        revision=feed.revision,
        query_id=feed.query_id,
        standard=feed.standard,
        version=feed.version,
        entity=feed.entity,
        static_gtfs_ref=feed.static_gtfs_ref,
        system_info=feed.system_info,
        source_column=feed.source_column,
        column_map=feed.column_map,
        on_error=feed.on_error,
        last_good_max_age_seconds=feed.last_good_max_age_seconds,
        retire_on_failure=feed.retire_on_failure,
        visibility=feed.visibility,
        binding_state=binding_state,
    )


def _check(redash: RedashClient, settings: Settings, body: PublishedFeedIn) -> str:
    needs = needs_for(body.standard, body.entity)
    columns: tuple[str, ...] = ()
    if body.query_id is not None:
        require_a_readable_query(redash, settings, body.query_id)
        if needs.column_map:
            columns = query_result_columns(redash, body.query_id, settings.redash_service_api_key)
    if not needs.column_map:
        return NOTHING_TO_CHECK
    check = check_column_map(body.standard, body.entity, body.column_map, columns)
    if check.state == "invalid":
        raise ApiError(
            ErrorId.PUBLISHED_FEED_BINDING_INVALID,
            "the column map cannot produce this feed: " + "; ".join(check.problems),
            status_code=422,
        )
    return check.state


@router.get("", response_model=list[PublishedFeedOut])
def list_feeds(identity: IdentityDep, db: DbDep) -> list[PublishedFeedOut]:
    rows = db.execute(
        select(PublishedFeed).where(PublishedFeed.org_slug == identity.org_slug).order_by(PublishedFeed.slug)
    ).scalars()
    return [_out(row, UNKNOWN_STATE) for row in rows]


@router.post("", response_model=PublishedFeedOut, status_code=201)
def create_feed(
    identity: IdentityDep, db: DbDep, redash: RedashDep, settings: SettingsDep, body: PublishedFeedIn
) -> PublishedFeedOut:
    require_admin(identity)
    if db.get(PublishedFeed, (identity.org_slug, body.slug)) is not None:
        raise ApiError(
            ErrorId.PUBLISHED_FEED_SLUG_TAKEN,
            f"a feed is already published at {body.slug!r}",
            status_code=409,
        )

    state = _check(redash, settings, body)
    feed = PublishedFeed(
        org_slug=identity.org_slug,
        slug=body.slug,
        revision=1,
        query_id=body.query_id,
        standard=body.standard,
        version=body.version,
        entity=body.entity,
        static_gtfs_ref=body.static_gtfs_ref,
        system_info=body.system_info,
        source_column=body.source_column,
        column_map=body.column_map,
        on_error=body.on_error,
        last_good_max_age_seconds=body.last_good_max_age_seconds,
        retire_on_failure=body.retire_on_failure,
        visibility=body.visibility,
        created_by_user_id=identity.user_id,
    )
    db.add(feed)
    try:
        db.commit()
    except IntegrityError as clash:
        db.rollback()
        if _public_address_taken(clash):
            raise _public_address_conflict(body.slug, clash) from clash
        if db.get(PublishedFeed, (identity.org_slug, body.slug)) is None:
            raise
        raise ApiError(
            ErrorId.PUBLISHED_FEED_SLUG_TAKEN,
            f"a feed is already published at {body.slug!r}",
            status_code=409,
        ) from clash
    return _out(feed, state)


@router.get("/{slug}", response_model=PublishedFeedOut)
def get_feed(identity: IdentityDep, db: DbDep, slug: str) -> PublishedFeedOut:
    return _out(load_feed(db, identity.org_slug, slug), UNKNOWN_STATE)


@router.put("/{slug}", response_model=PublishedFeedOut)
def update_feed(
    identity: IdentityDep, db: DbDep, redash: RedashDep, settings: SettingsDep, slug: str, body: PublishedFeedIn
) -> PublishedFeedOut:
    require_admin(identity)
    feed = load_feed(db, identity.org_slug, slug)

    if body.slug != slug:
        raise ApiError(
            ErrorId.INVALID_REQUEST,
            f"the body names feed {body.slug!r} but the path names {slug!r}; a feed cannot be renamed here",
            status_code=422,
        )

    state = _check(redash, settings, body)

    feed.query_id = body.query_id
    feed.standard = body.standard
    feed.version = body.version
    feed.entity = body.entity
    feed.static_gtfs_ref = body.static_gtfs_ref
    feed.system_info = body.system_info
    feed.source_column = body.source_column
    feed.column_map = body.column_map
    feed.on_error = body.on_error
    feed.last_good_max_age_seconds = body.last_good_max_age_seconds
    feed.retire_on_failure = body.retire_on_failure
    feed.visibility = body.visibility
    feed.revision += 1
    try:
        take_the_feed_off_the_air(db, feed)
        db.commit()
    except IntegrityError as clash:
        db.rollback()
        if not _public_address_taken(clash):
            raise
        raise _public_address_conflict(body.slug, clash) from clash
    return _out(feed, state)


@router.delete("/{slug}", status_code=204)
def delete_feed(identity: IdentityDep, db: DbDep, slug: str) -> Response:
    require_admin(identity)
    feed = db.get(PublishedFeed, (identity.org_slug, slug))
    if feed is not None:
        take_the_feed_off_the_air(db, feed)
        db.delete(feed)
        db.commit()
    return Response(status_code=204)
