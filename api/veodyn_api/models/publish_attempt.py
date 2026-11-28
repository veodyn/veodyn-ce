from datetime import datetime
from typing import Any, cast

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    LargeBinary,
    PrimaryKeyConstraint,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine.default import DefaultExecutionContext
from sqlalchemy.orm import Mapped, mapped_column

from veodyn_api.models.base import Base


class NoSourceVersion(Exception):
    pass


def source_version_of_a_query_backed_insert(context: DefaultExecutionContext) -> int:
    parameters = context.get_current_parameters()  # type: ignore[no-untyped-call]
    version = cast("int | None", parameters.get("query_result_id"))
    if version is None:
        raise NoSourceVersion(
            "source_version has no default on an attempt with no query result id: pass it explicitly. "
            "This default computes a value only for an INSERT carrying query_result_id, and is never "
            "rerun on an UPDATE, a merge() or a raw-SQL write."
        )
    return version


class PublishAttempt(Base):
    __tablename__ = "publish_attempt"
    __table_args__ = (
        PrimaryKeyConstraint("org_slug", "slug", "attempt_id"),
        CheckConstraint(
            "decision IN ('published', 'blocked', 'failed')",
            name="ck_publish_attempt_decision",
        ),
        CheckConstraint(
            "(decision = 'published') = (feed_bytes IS NOT NULL OR feed_files IS NOT NULL)",
            name="ck_publish_attempt_artifact_matches_decision",
        ),
        CheckConstraint(
            "NOT (feed_bytes IS NOT NULL AND feed_files IS NOT NULL)",
            name="ck_publish_attempt_one_artifact_kind",
        ),
        Index(
            "uq_publish_attempt_current",
            "org_slug",
            "slug",
            unique=True,
            postgresql_where=text("is_current"),
        ),
    )

    org_slug: Mapped[str] = mapped_column(Text, primary_key=True)
    slug: Mapped[str] = mapped_column(Text, primary_key=True)
    attempt_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    binding_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    query_result_id: Mapped[int | None] = mapped_column(Integer, nullable=True)

    source_version: Mapped[int] = mapped_column(
        Integer, nullable=False, default=source_version_of_a_query_backed_insert
    )

    decision: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False, server_default="")

    feed_bytes: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)

    feed_files: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True), nullable=True)

    feed_timestamp: Mapped[int | None] = mapped_column(Integer, nullable=True)

    findings: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, server_default="[]")
    enabled_rules: Mapped[list[str]] = mapped_column(JSONB, nullable=False, server_default="[]")

    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
