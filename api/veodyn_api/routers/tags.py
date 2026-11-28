from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from veodyn_api import registry
from veodyn_api.auth import Identity, require_identity
from veodyn_api.db import get_db
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.schemas.tag import TagCountOut, TagsIn, TagsOut
from veodyn_api.services import tag_rules
from veodyn_api.services import tags as tag_service

router = APIRouter(prefix="/tags", tags=["tags"])

IdentityDep = Annotated[Identity, Depends(require_identity)]
DbDep = Annotated[Session, Depends(get_db)]


def _object_query(org_slug: str, model: type[Any], object_id: str) -> Select[tuple[str]]:
    return select(model.id).where(model.org_slug == org_slug, model.id == object_id)


def _refuse_bad_tags(sent: list[str], wanted: list[str]) -> None:
    if len(sent) > tag_rules.MAX_TAGS_PER_OBJECT:
        raise ApiError(
            ErrorId.TOO_MANY_TAGS,
            f"an object may carry at most {tag_rules.MAX_TAGS_PER_OBJECT} tags, and this request sent {len(sent)}",
            status_code=422,
        )

    too_long = tag_rules.too_long_in(wanted)
    if too_long:
        raise ApiError(
            ErrorId.TAG_TOO_LONG,
            f"a tag may be at most {tag_rules.MAX_TAG_LENGTH} characters, and '{too_long[0][:40]}' runs to "
            f"{len(too_long[0])}",
            status_code=422,
        )

    reserved = tag_rules.reserved_in(wanted)
    if reserved:
        raise ApiError(
            ErrorId.TAG_PREFIX_RESERVED,
            f"'{tag_rules.RESERVED_PREFIX}' is reserved for domain membership, so {reserved[0]} cannot be added "
            "as a tag",
            status_code=422,
        )


def _authorize(
    descriptor: registry.ObjectType,
    object_id: str,
    identity: Identity,
    db: Session,
) -> Select[tuple[str]] | None:
    descriptor.authorize_tag_write(db, identity, object_id)
    if descriptor.model is None:
        return None
    return _object_query(identity.org_slug, descriptor.model, object_id)


@router.get(
    "",
    response_model=list[TagCountOut],
    description="""The org's tag vocabulary, unioned across every kind this service owns.

The same item shape Redash's QueryTagsResource returns, so the frontend
merges this with the query and dashboard vocabularies through one mapper.
Reserved `domain:` tags are excluded, so they can never be suggested.""",
)
def list_tags(identity: IdentityDep, db: DbDep) -> list[TagCountOut]:
    return [TagCountOut(name=name, count=count) for name, count in tag_service.vocabulary(db, identity.org_slug)]


@router.put(
    "/{object_type}/{object_id}",
    response_model=TagsOut,
    description="""Replace the whole tag set for one object.

Replace rather than add/remove because the frontend's TagsControl hands back
the full array on every change, which is idempotent under retry. Tags are
normalized here as well as in the browser, since this endpoint is reachable
without the UI and matching is exact, so one unnormalized write would split a
tag in two for everyone.""",
)
def set_tags(
    object_type: str,
    object_id: str,
    body: TagsIn,
    identity: IdentityDep,
    db: DbDep,
) -> TagsOut:
    descriptor = registry.taggable_type(object_type)
    wanted = tag_rules.normalize_all(body.tags)
    _refuse_bad_tags(body.tags, wanted)

    gate = _authorize(descriptor, object_id, identity, db)
    stored = tag_service.replace(db, identity.org_slug, object_type, object_id, wanted, gate)
    db.commit()
    return TagsOut(tags=stored)
