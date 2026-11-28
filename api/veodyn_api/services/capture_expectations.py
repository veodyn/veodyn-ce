from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.models.capture_expectation import CaptureExpectation

MIN_INTERVAL_SECONDS = 60
MAX_INTERVAL_SECONDS = 30 * 24 * 3600


def read_row(db: Session, *, org_slug: str, capture_id: str) -> CaptureExpectation | None:
    return db.get(CaptureExpectation, (org_slug, capture_id))


def read_alert_links(db: Session, org_slug: str) -> dict[str, int]:
    rows = db.execute(
        select(CaptureExpectation.feed_id, CaptureExpectation.alert_id).where(
            CaptureExpectation.org_slug == org_slug, CaptureExpectation.alert_id.is_not(None)
        )
    ).all()
    return {capture_id: alert_id for capture_id, alert_id in rows if alert_id is not None}


def read_expectations(db: Session, org_slug: str) -> dict[str, int]:
    rows = db.execute(
        select(CaptureExpectation.feed_id, CaptureExpectation.expected_interval_seconds).where(
            CaptureExpectation.org_slug == org_slug
        )
    ).all()
    return {capture_id: seconds for capture_id, seconds in rows}


def set_expectation(db: Session, *, org_slug: str, capture_id: str, seconds: int, user_id: int) -> None:
    if seconds < MIN_INTERVAL_SECONDS or seconds > MAX_INTERVAL_SECONDS:
        raise ApiError(
            ErrorId.CAPTURE_INTERVAL_INVALID,
            f"an expected interval has to be between {MIN_INTERVAL_SECONDS} and "
            f"{MAX_INTERVAL_SECONDS} seconds; got {seconds}",
            status_code=422,
        )
    statement = insert(CaptureExpectation).values(
        org_slug=org_slug,
        feed_id=capture_id,
        expected_interval_seconds=seconds,
        set_by_user_id=user_id,
    )
    db.execute(
        statement.on_conflict_do_update(
            index_elements=[CaptureExpectation.org_slug, CaptureExpectation.feed_id],
            set_={
                "expected_interval_seconds": statement.excluded.expected_interval_seconds,
                "set_by_user_id": statement.excluded.set_by_user_id,
            },
        )
    )
    db.commit()


def store_alert_link(db: Session, *, org_slug: str, capture_id: str, query_id: int, alert_id: int) -> None:
    row = db.get(CaptureExpectation, (org_slug, capture_id))
    if row is None:  # pragma: no cover
        return
    row.alert_id = alert_id
    row.alert_query_id = query_id
    db.commit()


def clear_expectation(db: Session, *, org_slug: str, capture_id: str) -> None:
    db.execute(
        delete(CaptureExpectation).where(
            CaptureExpectation.org_slug == org_slug, CaptureExpectation.feed_id == capture_id
        )
    )
    db.commit()
