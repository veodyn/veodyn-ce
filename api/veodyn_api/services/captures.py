import logging
from dataclasses import dataclass
from typing import Any

from veodyn_api.errors import ApiError
from veodyn_api.schemas.capture import CaptureOut
from veodyn_api.schemas.catalog import DatasetOut
from veodyn_api.services.redash import RedashClient

logger = logging.getLogger(__name__)

CADENCE_NAMES = {60: "minutely", 3600: "hourly", 86400: "daily", 604800: "weekly"}

CADENCE_UNITS = ((604800, "week"), (86400, "day"), (3600, "hour"), (60, "min"), (1, "sec"))

NO_SCHEDULE = "not scheduled"


def cadence_label(interval_seconds: int) -> str:
    if interval_seconds <= 0:
        return NO_SCHEDULE
    if interval_seconds in CADENCE_NAMES:
        return CADENCE_NAMES[interval_seconds]
    for size, unit in CADENCE_UNITS:
        if interval_seconds % size == 0:
            count = interval_seconds // size
            return f"every {count} {unit}{'' if count == 1 else 's'}"
    return NO_SCHEDULE


@dataclass(frozen=True)
class QueryFacts:
    interval_seconds: int
    data_source_id: int


def _interval_seconds(schedule: Any) -> int:
    if not isinstance(schedule, dict):
        return 0
    interval = schedule.get("interval")
    return interval if isinstance(interval, int) and not isinstance(interval, bool) else 0


def query_facts(
    redash: RedashClient, *, api_key: str | None = None, cookie: str | None = None
) -> dict[int, QueryFacts]:
    try:
        rows = redash.list_tagged("queries", "", api_key=api_key, cookie=cookie)
    except ApiError:
        logger.info("could not list the queries; feeds go without a cadence or a source")
        return {}
    facts: dict[int, QueryFacts] = {}
    for row in rows:
        query_id = row.get("id")
        if not isinstance(query_id, int):
            continue
        source_id = row.get("data_source_id")
        facts[query_id] = QueryFacts(
            interval_seconds=_interval_seconds(row.get("schedule")),
            data_source_id=source_id if isinstance(source_id, int) else 0,
        )
    return facts


def build_captures(
    datasets: list[DatasetOut],
    *,
    facts: dict[int, QueryFacts],
    sources: dict[int, str],
    expectations: dict[str, int] | None = None,
    alert_links: dict[str, int] | None = None,
) -> list[CaptureOut]:
    declared = expectations or {}
    armed = alert_links or {}
    captures: list[CaptureOut] = []
    for dataset in datasets:
        if dataset.origin != "capture":
            continue
        if not dataset.freshness.last_updated_at:
            continue
        fact = facts.get(dataset.sample_query_id or 0)
        expected = declared.get(dataset.id)
        interval = expected if expected is not None else (fact.interval_seconds if fact else 0)
        captures.append(
            CaptureOut(
                id=dataset.id,
                name=dataset.name,
                source=sources.get(fact.data_source_id, "") if fact else "",
                cadence=cadence_label(interval),
                cadence_source=("declared" if expected is not None else ("schedule" if interval > 0 else "none")),
                expected_interval_seconds=expected,
                alert_id=armed.get(dataset.id),
                last_received_at=dataset.freshness.last_updated_at,
                status=dataset.freshness.status,
                dataset_count=1,
            )
        )
    return captures
