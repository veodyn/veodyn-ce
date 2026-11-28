from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from veodyn_api import registry
from veodyn_api.auth import Identity, require_identity
from veodyn_api.db import get_db
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.schemas.favorite import FavoritesOut
from veodyn_api.services import favorites

router = APIRouter(prefix="/favorites", tags=["favorites"])

IdentityDep = Annotated[Identity, Depends(require_identity)]
DbDep = Annotated[Session, Depends(get_db)]


def _object_query(org_slug: str, descriptor: registry.ObjectType, object_id: str) -> Select[tuple[str]]:
    model = descriptor.model
    if model is None:
        raise ApiError(
            ErrorId.UNKNOWN_OBJECT_TYPE,
            f"'{descriptor.kind}' has no row in this service to star",
            status_code=404,
        )
    return select(model.id).where(model.org_slug == org_slug, model.id == object_id)


@router.get(
    "",
    response_model=FavoritesOut,
    description="""Every id this caller has starred, grouped by kind.

Whole sets rather than a page: the client marks rows by membership, which
needs all of them. One key per registered favoritable kind, present even when
empty, and a stored row whose kind is no longer registered is left out.""",
)
def list_favorites(identity: IdentityDep, db: DbDep) -> FavoritesOut:
    grouped: dict[str, list[str]] = {kind: [] for kind in registry.favoritable_kinds()}
    for object_type, object_id in favorites.starred(db, identity.org_slug, identity.user_id):
        if object_type in grouped:
            grouped[object_type].append(object_id)
    return FavoritesOut(grouped)


@router.post("/{object_type}/{object_id}", status_code=204)
def add_favorite(object_type: str, object_id: str, identity: IdentityDep, db: DbDep) -> Response:
    descriptor = registry.favoritable_type(object_type)
    starred_now = favorites.add(
        db,
        identity.org_slug,
        identity.user_id,
        object_type,
        object_id,
        _object_query(identity.org_slug, descriptor, object_id),
    )
    if not starred_now and not favorites.has(db, identity.org_slug, identity.user_id, object_type, object_id):
        db.rollback()
        raise ApiError(descriptor.not_found, f"{object_type} {object_id} does not exist", status_code=404)
    db.commit()
    return Response(status_code=204)


@router.delete(
    "/{object_type}/{object_id}",
    status_code=204,
    description="""Remove one star, whether or not the object still exists.

Removing the star of something already deleted is the tidy-up a caller should
be able to finish. The kind is still resolved, so a delete cannot address rows
of a kind this build does not serve.""",
)
def remove_favorite(object_type: str, object_id: str, identity: IdentityDep, db: DbDep) -> Response:
    registry.favoritable_type(object_type)
    favorites.remove(db, identity.org_slug, identity.user_id, object_type, object_id)
    db.commit()
    return Response(status_code=204)
