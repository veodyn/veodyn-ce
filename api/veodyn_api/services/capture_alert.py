import logging
from typing import Any

from sqlalchemy.orm import Session

from veodyn_api.models.capture_expectation import CaptureExpectation
from veodyn_api.services.redash import RedashClient
from veodyn_api.services.redash_lookups import warehouse_data_source_id

logger = logging.getLogger(__name__)

PROBE_COLUMN = "seconds_since_last_row"

CAPTURE_COLUMN = "captured_at"

LATE_AFTER_PERIODS = 2

MIN_PROBE_INTERVAL_SECONDS = 60


def probe_sql(database: str, table: str) -> str:
    return f"SELECT dateDiff('second', max({CAPTURE_COLUMN}), now()) AS {PROBE_COLUMN}\nFROM {database}.{table}"


def probe_interval(expected_interval_seconds: int) -> int:
    return max(MIN_PROBE_INTERVAL_SECONDS, expected_interval_seconds // 2)


def late_after_seconds(expected_interval_seconds: int) -> int:
    return expected_interval_seconds * LATE_AFTER_PERIODS


def probe_name(capture_name: str) -> str:
    return f"Veodyn capture probe: {capture_name}"


def alert_name(capture_name: str) -> str:
    return f"{capture_name} is late"


def derived_options(expected_interval_seconds: int, capture_id: str) -> dict[str, Any]:
    return {
        "column": PROBE_COLUMN,
        "op": ">",
        "value": float(late_after_seconds(expected_interval_seconds)),
        "selector": "first",
        "capture_id": capture_id,
    }


def merged_options(stored: Any, expected_interval_seconds: int, capture_id: str) -> dict[str, Any]:
    merged = dict(stored) if isinstance(stored, dict) else {}
    merged.pop("feed_id", None)
    merged.update(derived_options(expected_interval_seconds, capture_id))
    merged.setdefault("muted", False)
    return merged


def arm(
    redash: RedashClient,
    *,
    capture_id: str,
    capture_name: str,
    database: str,
    table: str,
    expected_interval_seconds: int,
    api_key: str | None,
) -> tuple[int, int]:
    created_query = redash.create_query(
        name=probe_name(capture_name),
        query=probe_sql(database, table),
        data_source_id=warehouse_data_source_id(redash, api_key=api_key),
        schedule_interval=probe_interval(expected_interval_seconds),
        description=(
            "Written by Veodyn to watch how long this capture has been quiet. "
            "Editing it changes when the capture's late alert fires."
        ),
        api_key=api_key,
    )
    query_id = int(created_query["id"])
    created_alert = redash.create_alert(
        name=alert_name(capture_name),
        query_id=query_id,
        options={**derived_options(expected_interval_seconds, capture_id), "muted": False},
        rearm=None,
        api_key=api_key,
    )
    return query_id, int(created_alert["id"])


def resync(
    redash: RedashClient,
    row: CaptureExpectation,
    *,
    capture_id: str,
    api_key: str | None,
) -> bool:
    alert_id = row.alert_id
    if alert_id is None:
        return False
    stored = redash.get_alert(alert_id, api_key=api_key)
    if stored is None:
        return False
    written = redash.update_alert(
        alert_id,
        payload={"options": merged_options(stored.get("options"), row.expected_interval_seconds, capture_id)},
        api_key=api_key,
    )
    return written is not None


def disarm(redash: RedashClient, row: CaptureExpectation, *, api_key: str | None) -> None:
    if row.alert_id is not None:
        redash.delete_alert(row.alert_id, api_key=api_key)
    if row.alert_query_id is not None:
        redash.archive_query(row.alert_query_id, api_key=api_key)


def clear_alert_link(db: Session, row: CaptureExpectation) -> None:
    with Session(bind=db.get_bind()) as writer:
        stored = writer.get(CaptureExpectation, (row.org_slug, row.feed_id))
        if stored is not None:
            stored.alert_id = None
            stored.alert_query_id = None
        writer.commit()
    row.alert_id = None
    row.alert_query_id = None
