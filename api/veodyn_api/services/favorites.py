from collections.abc import Sequence

from sqlalchemy import Select, delete, literal, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from veodyn_api.models import Favorite


def starred(db: Session, org_slug: str, user_id: int) -> Sequence[tuple[str, str]]:
    return [
        (object_type, object_id)
        for object_type, object_id in db.execute(
            select(Favorite.object_type, Favorite.object_id)
            .where(Favorite.org_slug == org_slug, Favorite.user_id == user_id)
            .order_by(Favorite.created_at)
        ).all()
    ]


def add(
    db: Session,
    org_slug: str,
    user_id: int,
    object_type: str,
    object_id: str,
    exists: Select[tuple[str]],
) -> bool:
    written = db.execute(
        insert(Favorite)
        .from_select(
            ["org_slug", "user_id", "object_type", "object_id"],
            select(
                literal(org_slug),
                literal(user_id),
                literal(object_type),
                literal(object_id),
            ).where(exists.exists()),
        )
        .on_conflict_do_nothing()
        .returning(Favorite.object_id)
    ).first()
    return written is not None


def has(db: Session, org_slug: str, user_id: int, object_type: str, object_id: str) -> bool:
    return (
        db.execute(
            select(Favorite.object_id).where(
                Favorite.org_slug == org_slug,
                Favorite.user_id == user_id,
                Favorite.object_type == object_type,
                Favorite.object_id == object_id,
            )
        ).first()
        is not None
    )


def remove(db: Session, org_slug: str, user_id: int, object_type: str, object_id: str) -> None:
    db.execute(
        delete(Favorite).where(
            Favorite.org_slug == org_slug,
            Favorite.user_id == user_id,
            Favorite.object_type == object_type,
            Favorite.object_id == object_id,
        )
    )


def forget_object(db: Session, org_slug: str, object_type: str, object_id: str) -> None:
    db.execute(
        delete(Favorite).where(
            Favorite.org_slug == org_slug,
            Favorite.object_type == object_type,
            Favorite.object_id == object_id,
        )
    )
