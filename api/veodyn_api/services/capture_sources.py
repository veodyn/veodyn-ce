from datetime import UTC, datetime
from typing import Any

from veodyn_api.registry import DatasetSource
from veodyn_api.services.clickhouse import ClickHouseClient, WarehouseDatabaseMissing, WarehouseTableMissing

DEFAULT_REGISTRY_DATABASE = "historical"


def registry_table(default_database: str) -> str:
    return f"{default_database or DEFAULT_REGISTRY_DATABASE}._catalog"


def split_qualified(qualified: str, default_database: str) -> tuple[str, str]:
    database, _, table = qualified.partition(".")
    return (database, table) if table else (default_database, qualified)


def is_identifier(value: str) -> bool:
    return (
        bool(value)
        and (value[0].isalpha() or value[0] == "_")
        and all(char.isalnum() or char == "_" for char in value)
    )


def iso_utc(value: Any) -> str | None:
    if not value:
        return None
    text = str(value).strip()
    if not text or text.startswith("1970-01-01 00:00:00"):
        return None
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC).isoformat().replace("+00:00", "Z")


def capture_sources(client: ClickHouseClient, default_database: str) -> list[DatasetSource]:
    try:
        rows = client.query(
            f"SELECT query_id, table_name, query_name FROM {registry_table(default_database)} FINAL "
            "ORDER BY query_name, query_id"
        )
    except (WarehouseTableMissing, WarehouseDatabaseMissing):
        return []
    sources = []
    for row in rows:
        database, table = split_qualified(str(row.get("table_name", "")), default_database)
        if not is_identifier(table) or not is_identifier(database):
            continue
        query_name = str(row.get("query_name") or "").strip()
        sources.append(
            DatasetSource(
                table=table,
                database=database,
                name=query_name or table,
                query_id=int(row.get("query_id") or 0),
                query_name=query_name,
            )
        )
    return sources
