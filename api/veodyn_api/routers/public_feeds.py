import time
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from veodyn_api.db import get_db
from veodyn_api.errors import ErrorId
from veodyn_api.models.publish_attempt import PublishAttempt
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.public_feed_lookup import not_found, served

router = APIRouter(prefix="/public/feeds", tags=["public-feeds"])

DbDep = Annotated[Session, Depends(get_db)]

TokenParam = Annotated[
    str | None,
    Query(description="A token issued for a private feed. A public feed serves without one."),
]

GTFS_RT_CONTENT_TYPE = "application/x-protobuf"
GBFS_CONTENT_TYPE = "application/json"

GBFS_DISCOVERY_FILE = "gbfs.json"
GBFS_STANDARD = "gbfs"

BEARER_SCHEME = "bearer"


def _now_epoch() -> int:
    return int(time.time())


def _bearer_token(header: str | None) -> str | None:
    if header is None:
        return None
    parts = header.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != BEARER_SCHEME:
        return None
    return parts[1].strip() or None


def _presented_token(request: Request, query_token: str | None) -> str | None:
    header_token = _bearer_token(request.headers.get("authorization"))
    if query_token and header_token and query_token != header_token:
        return None
    return query_token or header_token or None


def _too_stale(slug: str, cap_seconds: int | None) -> JSONResponse:
    if cap_seconds is None:
        return JSONResponse(
            status_code=503,
            content={
                "error": {
                    "id": ErrorId.PUBLIC_FEED_TOO_STALE.value,
                    "message": (
                        f"the feed at {slug!r} is set to last_good but carries no age cap, "
                        "so nothing can be certified fresh enough to serve"
                    ),
                }
            },
        )
    return JSONResponse(
        status_code=503,
        headers={"retry-after": str(cap_seconds)},
        content={
            "error": {
                "id": ErrorId.PUBLIC_FEED_TOO_STALE.value,
                "message": (
                    f"the feed at {slug!r} has no artifact newer than its {cap_seconds}s "
                    "last-good age cap, so it is withheld rather than served stale"
                ),
            }
        },
    )


def _staleness_refusal(feed: PublishedFeed, artifact: PublishAttempt, slug: str) -> JSONResponse | None:
    if feed.on_error != "last_good":
        return None
    cap = feed.last_good_max_age_seconds
    stamp = artifact.feed_timestamp
    if cap is None or stamp is None or _now_epoch() - stamp > cap:
        return _too_stale(slug, cap)
    return None


@router.get(
    "/{slug}",
    response_class=Response,
    responses={
        200: {
            "content": {
                GTFS_RT_CONTENT_TYPE: {"schema": {"type": "string", "format": "binary"}},
                GBFS_CONTENT_TYPE: {"schema": {"type": "object"}},
            },
            "description": "The feed's current artifact: a GTFS-Realtime message, or a GBFS discovery document.",
        }
    },
    description="""The current artifact for one feed, by its standard.

Public with or without a token, private only with one a resolver grants.""",
)
def get_public_feed(slug: str, request: Request, db: DbDep, token: TokenParam = None) -> Response:
    feed, artifact = served(db, slug, _presented_token(request, token))

    discovery: Any | None = None
    if feed.standard == GBFS_STANDARD:
        if artifact.feed_files is None:
            raise not_found(slug)
        discovery = artifact.feed_files.get(GBFS_DISCOVERY_FILE)
        if discovery is None:
            raise not_found(slug)
    elif artifact.feed_bytes is None:
        raise not_found(slug)

    stale = _staleness_refusal(feed, artifact, slug)
    if stale is not None:
        return stale

    if discovery is not None:
        return JSONResponse(status_code=200, content=discovery)
    return Response(content=artifact.feed_bytes, media_type=GTFS_RT_CONTENT_TYPE)


@router.get(
    "/{slug}/{file_name}",
    description="""One member file of a GBFS artifact.

Every refusal is the same 404 as the discovery route's, whatever caused it:
an unknown slug, a private feed reached without a token a resolver grants,
nothing published, a gtfs-rt feed with no member files at all, or a name
outside the published set. The name is never echoed back, so the file set
cannot be enumerated either.

The missing-file 404 comes BEFORE the staleness branch on purpose. The 503
does disclose that the slug names a live feed, and a name that is not in the
set must not answer differently for a stale feed than for any other.""",
)
def get_public_feed_file(
    slug: str, file_name: str, request: Request, db: DbDep, token: TokenParam = None
) -> JSONResponse:
    feed, artifact = served(db, slug, _presented_token(request, token))
    if feed.standard != GBFS_STANDARD or artifact.feed_files is None or file_name not in artifact.feed_files:
        raise not_found(slug)

    stale = _staleness_refusal(feed, artifact, slug)
    if stale is not None:
        return stale

    return JSONResponse(status_code=200, content=artifact.feed_files[file_name])
