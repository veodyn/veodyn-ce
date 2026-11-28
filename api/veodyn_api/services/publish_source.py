from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash import RedashClient


@dataclass(frozen=True)
class LatestResult:
    result_id: int
    rows: list[dict[str, Any]]
    retrieved_at: int


def _epoch(raw: object, query_id: int) -> int:
    parsed: datetime | None = None
    if isinstance(raw, str):
        try:
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            parsed = None
    if parsed is None:
        raise ApiError(
            ErrorId.PUBLISHED_FEED_NO_RESULT,
            f"the cached result for query {query_id} does not say when it was retrieved, "
            "so the feed header cannot honestly state its age",
            status_code=422,
        )
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return int(parsed.timestamp())


def latest_result(redash: RedashClient, query_id: int, api_key: str) -> LatestResult:
    query = redash.get_query(query_id, api_key=api_key)
    result_id = query.get("latest_query_data_id")
    if not isinstance(result_id, int):
        raise ApiError(
            ErrorId.PUBLISHED_FEED_NO_RESULT,
            f"query {query_id} has no cached result yet, so there is nothing to publish",
            status_code=422,
        )

    payload = redash.get_query_result(result_id, api_key=api_key)
    result = payload.get("query_result")
    inner = result.get("data") if isinstance(result, dict) else None
    rows = inner.get("rows") if isinstance(inner, dict) else None
    if not isinstance(rows, list):
        raise ApiError(
            ErrorId.PUBLISHED_FEED_NO_RESULT,
            f"the cached result for query {query_id} carries no rows",
            status_code=422,
        )

    if any(not isinstance(row, dict) for row in rows):
        raise ApiError(
            ErrorId.PUBLISHED_FEED_NO_RESULT,
            f"the cached result for query {query_id} carries a row that is not an object, "
            "and publishing the rest would drop it without saying so",
            status_code=422,
        )

    retrieved_at = result.get("retrieved_at") if isinstance(result, dict) else None
    return LatestResult(
        result_id=result_id,
        rows=list(rows),
        retrieved_at=_epoch(retrieved_at, query_id),
    )
