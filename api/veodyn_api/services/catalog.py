from datetime import UTC, datetime, timedelta
from typing import Any

from veodyn_api import registry
from veodyn_api.registry import DatasetSource
from veodyn_api.schemas.catalog import (
    DatasetColumnOut,
    DatasetCoverageOut,
    DatasetFreshnessOut,
    DatasetOut,
)
from veodyn_api.services.capture_sources import iso_utc
from veodyn_api.services.clickhouse import ClickHouseClient, WarehouseColumnMissing, WarehouseTableMissing


def _columns_by_table(client: ClickHouseClient, databases: set[str]) -> dict[str, list[dict[str, Any]]]:
    if not databases:
        return {}
    rows = client.query(
        "SELECT database, table, name, type "
        "FROM system.columns "
        "WHERE database IN {databases:Array(String)} "
        "ORDER BY position",
        {"databases": "['" + "','".join(sorted(databases)) + "']"},
    )
    by_table: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        key = f"{row.get('database')}.{row.get('table')}"
        by_table.setdefault(key, []).append(row)
    return by_table


def _rows_by_table(client: ClickHouseClient, databases: set[str]) -> dict[str, int]:
    if not databases:
        return {}
    rows = client.query(
        "SELECT database, name, total_rows FROM system.tables WHERE database IN {databases:Array(String)}",
        {"databases": "['" + "','".join(sorted(databases)) + "']"},
    )
    return {f"{row.get('database')}.{row.get('name')}": int(row.get("total_rows") or 0) for row in rows}


def _span(client: ClickHouseClient, entry: DatasetSource) -> tuple[str | None, str | None]:
    rows = client.query(
        f"SELECT min(captured_at) AS start, max(captured_at) AS end FROM {entry.database}.{entry.table}"
    )
    if not rows:
        return None, None
    return iso_utc(rows[0].get("start")), iso_utc(rows[0].get("end"))


CAPTURE_COLUMN_ABOUT = {
    "captured_at": "The capture timestamp: one distinct value per scheduled run of the source query.",
    "query_id": "The Redash query this capture came from. Constant within one table.",
}


def _column_out(row: dict[str, Any]) -> DatasetColumnOut:
    name = str(row.get("name") or "")
    return DatasetColumnOut(name=name, type=str(row.get("type") or ""), description=CAPTURE_COLUMN_ABOUT.get(name))


def _describe(entry: DatasetSource, row_count: int) -> str:
    if entry.description:
        return entry.description
    if entry.origin != "capture":
        return ""
    captured = f"Captured from Redash query {entry.query_id}" if entry.query_id else "Captured from Redash"
    return f"{captured} on every scheduled run. {row_count:,} rows so far."


def _matches(entry: DatasetSource, needle: str) -> bool:
    return needle in entry.name.lower() or needle in entry.table.lower()


def dataset_ids(client: ClickHouseClient, default_database: str) -> set[str]:
    return {source.table for source in apply_shadowing(list(registry.dataset_sources(client, default_database)))}


def apply_shadowing(sources: list[DatasetSource]) -> list[DatasetSource]:
    shadowed = {source.shadows for source in sources if source.shadows}
    return [source for source in sources if source.table not in shadowed]


def build_catalog(
    client: ClickHouseClient,
    *,
    database: str,
    stale_after_minutes: int,
    q: str | None = None,
    now: datetime | None = None,
    tags: dict[str, list[str]] | None = None,
) -> list[DatasetOut]:
    sources = apply_shadowing(list(registry.dataset_sources(client, database)))
    needle = (q or "").strip().lower()
    if needle:
        sources = [source for source in sources if _matches(source, needle)]
    if not sources:
        return []

    databases = {source.database for source in sources}
    columns = _columns_by_table(client, databases)
    row_counts = _rows_by_table(client, databases)
    moment = now or datetime.now(UTC)
    stale_before = moment - timedelta(minutes=stale_after_minutes)

    datasets = []
    for source in sources:
        key = f"{source.database}.{source.table}"
        try:
            start, end = _span(client, source)
        except (WarehouseTableMissing, WarehouseColumnMissing):
            start, end = None, None
        last_seen = end or ""
        fresh = end is not None and datetime.fromisoformat(end.replace("Z", "+00:00")) >= stale_before
        row_count = source.row_count if source.row_count is not None else row_counts.get(key, 0)
        datasets.append(
            DatasetOut(
                id=source.table,
                name=source.name,
                description=_describe(source, row_count),
                domain=None,
                schema=[_column_out(row) for row in columns.get(key, [])],
                freshness=DatasetFreshnessOut(
                    last_updated_at=last_seen,
                    status="fresh" if fresh else "stale",
                    capture_id=source.table if source.origin == "capture" else None,
                ),
                coverage=DatasetCoverageOut(start=start or "", end=end or ""),
                row_count=row_count,
                sources=[source.query_name] if source.query_name else [],
                tags=(tags or {}).get(source.table, []),
                sample_query_id=source.query_id or None,
                origin=source.origin,
                writable=source.writable,
            )
        )
    return datasets
