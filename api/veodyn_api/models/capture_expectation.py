from datetime import datetime

from sqlalchemy import DateTime, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from veodyn_api.models.base import Base


class CaptureExpectation(Base):
    __tablename__ = "capture_expectation"

    org_slug: Mapped[str] = mapped_column(Text, primary_key=True)
    feed_id: Mapped[str] = mapped_column(Text, primary_key=True)

    expected_interval_seconds: Mapped[int] = mapped_column(Integer, nullable=False)

    set_by_user_id: Mapped[int] = mapped_column(Integer, nullable=False)

    alert_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    alert_query_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
