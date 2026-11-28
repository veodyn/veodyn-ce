import logging

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash import RedashClient

logger = logging.getLogger(__name__)

WAREHOUSE_SOURCE_TYPE = "clickhouse"
"""Redash derives a runner's type from its class name, so the ClickHouse runner
in `node/redash/query_runner/clickhouse.py` registers under this string."""


def data_source_names(
    redash: RedashClient, *, api_key: str | None = None, cookie: str | None = None
) -> dict[int, str]:
    try:
        sources = redash.list_data_sources(api_key=api_key, cookie=cookie)
    except ApiError:
        logger.info("could not list the data sources; what they label goes unnamed")
        return {}
    return {
        source["id"]: name
        for source in sources
        if isinstance(source.get("id"), int) and (name := str(source.get("name") or "").strip())
    }


def warehouse_data_source_id(redash: RedashClient, *, api_key: str | None = None, cookie: str | None = None) -> int:
    sources = redash.list_data_sources(api_key=api_key, cookie=cookie)
    warehouses = [
        source_id
        for source in sources
        if isinstance(source_id := source.get("id"), int)
        and str(source.get("type") or "").strip() == WAREHOUSE_SOURCE_TYPE
    ]
    if len(warehouses) != 1:
        raise ApiError(
            ErrorId.WAREHOUSE_SOURCE_UNRESOLVABLE,
            f"this deployment has {len(warehouses)} redash data sources of type "
            f"{WAREHOUSE_SOURCE_TYPE!r}, so there is no one warehouse to run a generated query on",
            status_code=503,
        )
    return warehouses[0]
