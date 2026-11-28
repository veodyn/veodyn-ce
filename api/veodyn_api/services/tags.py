import hashlib
from collections.abc import Sequence

from sqlalchemy import Select, delete, func, literal, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from veodyn_api.models import TagAssignment
from veodyn_api.services.tag_rules import RESERVED_PREFIX


def _lock_key(org_slug: str, object_type: str, object_id: str) -> int:
    key = "\x00".join((org_slug, object_type, object_id))
    return int.from_bytes(hashlib.blake2b(key.encode(), digest_size=8).digest(), "big", signed=True)


def _lock_object(db: Session, org_slug: str, object_type: str, object_id: str) -> None:
    db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _lock_key(org_slug, object_type, object_id)})


def tags_for(db: Session, org_slug: str, object_type: str, object_id: str) -> list[str]:
    return sorted(
        db.scalars(
            select(TagAssignment.tag).where(
                TagAssignment.org_slug == org_slug,
                TagAssignment.object_type == object_type,
                TagAssignment.object_id == object_id,
            )
        ).all()
    )


def tags_by_object(db: Session, org_slug: str, object_type: str, object_ids: Sequence[str]) -> dict[str, list[str]]:
    if not object_ids:
        return {}
    rows = db.execute(
        select(TagAssignment.object_id, TagAssignment.tag).where(
            TagAssignment.org_slug == org_slug,
            TagAssignment.object_type == object_type,
            TagAssignment.object_id.in_(list(object_ids)),
        )
    ).all()
    by_object: dict[str, list[str]] = {}
    for object_id, tag in rows:
        by_object.setdefault(object_id, []).append(tag)
    return {object_id: sorted(tags) for object_id, tags in by_object.items()}


def tags_by_org(db: Session, org_slug: str, object_type: str) -> dict[str, list[str]]:
    rows = db.execute(
        select(TagAssignment.object_id, TagAssignment.tag).where(
            TagAssignment.org_slug == org_slug,
            TagAssignment.object_type == object_type,
        )
    ).all()
    by_object: dict[str, list[str]] = {}
    for object_id, tag in rows:
        by_object.setdefault(object_id, []).append(tag)
    return {object_id: sorted(tags) for object_id, tags in by_object.items()}


def replace(
    db: Session,
    org_slug: str,
    object_type: str,
    object_id: str,
    tags: Sequence[str],
    exists: Select[tuple[str]] | None = None,
) -> list[str]:
    _lock_object(db, org_slug, object_type, object_id)

    gate = [exists.exists()] if exists is not None else []

    db.execute(
        delete(TagAssignment).where(
            TagAssignment.org_slug == org_slug,
            TagAssignment.object_type == object_type,
            TagAssignment.object_id == object_id,
            *gate,
        )
    )
    for tag in tags:
        db.execute(
            insert(TagAssignment)
            .from_select(
                ["org_slug", "object_type", "object_id", "tag"],
                select(
                    literal(org_slug),
                    literal(object_type),
                    literal(object_id),
                    literal(tag),
                ).where(*gate),
            )
            .on_conflict_do_nothing()
        )

    return tags_for(db, org_slug, object_type, object_id)


def vocabulary(db: Session, org_slug: str) -> list[tuple[str, int]]:
    return [
        (tag, count)
        for tag, count in db.execute(
            select(TagAssignment.tag, func.count().label("count"))
            .where(
                TagAssignment.org_slug == org_slug,
                ~TagAssignment.tag.startswith(RESERVED_PREFIX),
            )
            .group_by(TagAssignment.tag)
            .order_by(func.count().desc(), TagAssignment.tag.asc())
        ).all()
    ]


def forget_object(db: Session, org_slug: str, object_type: str, object_id: str) -> None:
    _lock_object(db, org_slug, object_type, object_id)

    db.execute(
        delete(TagAssignment).where(
            TagAssignment.org_slug == org_slug,
            TagAssignment.object_type == object_type,
            TagAssignment.object_id == object_id,
        )
    )
