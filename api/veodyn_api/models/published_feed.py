from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, Integer, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from veodyn_api.models.base import Base


class PublishedFeed(Base):
    __tablename__ = "published_feed"
    __table_args__ = (
        CheckConstraint(
            "(on_error = 'last_good') = (last_good_max_age_seconds IS NOT NULL)",
            name="ck_published_feed_cap_matches_mode",
        ),
        CheckConstraint(
            "on_error IN ('block', 'last_good')",
            name="ck_published_feed_on_error",
        ),
        CheckConstraint(
            "visibility IN ('private', 'public')",
            name="ck_published_feed_visibility",
        ),
        CheckConstraint(
            "(standard = 'gtfs-rt') = (static_gtfs_ref IS NOT NULL)",
            name="ck_published_feed_static_ref_matches_standard",
        ),
        CheckConstraint(
            "(standard = 'gbfs') = (system_info IS NOT NULL)",
            name="ck_published_feed_system_info_matches_standard",
        ),
        Index(
            "uq_published_feed_public_slug",
            "slug",
            unique=True,
            postgresql_where=text("visibility = 'public'"),
        ),
    )

    org_slug: Mapped[str] = mapped_column(Text, primary_key=True)
    slug: Mapped[str] = mapped_column(Text, primary_key=True)

    revision: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    query_id: Mapped[int | None] = mapped_column(Integer, nullable=True)

    standard: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[str] = mapped_column(Text, nullable=False)
    entity: Mapped[str] = mapped_column(Text, nullable=False)

    static_gtfs_ref: Mapped[str | None] = mapped_column(Text, nullable=True)

    system_info: Mapped[dict[str, str] | None] = mapped_column(JSONB(none_as_null=True), nullable=True)

    source_column: Mapped[str | None] = mapped_column(Text, nullable=True)

    column_map: Mapped[dict[str, str]] = mapped_column(JSONB, nullable=False)

    on_error: Mapped[str] = mapped_column(Text, nullable=False, server_default="block")
    last_good_max_age_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)

    retire_on_failure: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))

    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="private")

    created_by_user_id: Mapped[int] = mapped_column(Integer, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
