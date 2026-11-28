from sqlalchemy.orm import Session

from veodyn_api import registry
from veodyn_api.schemas.catalog import DomainHubOut
from veodyn_api.services.capture_sources import registry_table
from veodyn_api.services.clickhouse import ClickHouseClient, WarehouseDatabaseMissing, WarehouseTableMissing
from veodyn_api.services.redash import RedashClient

TAG_PREFIX = "domain:"


def domain_tag(key: str) -> str:
    return f"{TAG_PREFIX}{key}"


def humanize(key: str) -> str:
    words = key.replace("_", " ").replace("-", " ").split()
    return " ".join(word[:1].upper() + word[1:] for word in words) or key


def _tagged_ids(
    client: RedashClient, collection: str, key: str, *, api_key: str | None, cookie: str | None
) -> list[int]:
    rows = client.list_tagged(collection, domain_tag(key), api_key=api_key, cookie=cookie)
    ids = []
    for row in rows:
        row_id = row.get("id")
        if isinstance(row_id, int) and not isinstance(row_id, bool):
            ids.append(row_id)
        elif isinstance(row_id, str) and row_id.isdigit():
            ids.append(int(row_id))
    return ids


def _resolve_shadow_chain(replacements: dict[str, str], name: str) -> str:
    seen = {name}
    while name in replacements and replacements[name] not in seen:
        name = replacements[name]
        seen.add(name)
    return name


def _dataset_ids(warehouse: ClickHouseClient, query_ids: list[int], default_database: str) -> list[str]:
    if not query_ids:
        return []
    wanted = ",".join(str(int(query_id)) for query_id in query_ids)
    try:
        rows = warehouse.query(
            f"SELECT table_name FROM {registry_table(default_database)} FINAL "
            f"WHERE query_id IN ({wanted}) ORDER BY table_name"
        )
    except (WarehouseTableMissing, WarehouseDatabaseMissing):
        return []
    names = []
    for row in rows:
        qualified = str(row.get("table_name") or "")
        names.append(qualified.rpartition(".")[2] or qualified)
    replacements = {
        source.shadows: source.table
        for source in registry.dataset_sources(warehouse, default_database)
        if source.shadows
    }
    return [_resolve_shadow_chain(replacements, name) for name in names if name]


def build_domain_hub(
    key: str,
    *,
    redash: RedashClient,
    warehouse: ClickHouseClient,
    db: Session,
    org_slug: str,
    api_key: str | None,
    cookie: str | None,
    default_database: str,
) -> DomainHubOut:
    query_ids = _tagged_ids(redash, "queries", key, api_key=api_key, cookie=cookie)
    dashboard_ids = _tagged_ids(redash, "dashboards", key, api_key=api_key, cookie=cookie)
    return DomainHubOut(
        key=key,
        label=humanize(key),
        icon=None,
        dataset_ids=_dataset_ids(warehouse, query_ids, default_database),
        dashboard_ids=dashboard_ids,
        counters=registry.counters(db, org_slug, key),
    )


def discover_keys(
    redash: RedashClient, db: Session, org_slug: str, *, api_key: str | None, cookie: str | None
) -> list[str]:
    keys: set[str] = set()
    for collection in ("queries", "dashboards"):
        for row in redash.list_tagged(collection, "", api_key=api_key, cookie=cookie):
            tags = row.get("tags")
            if not isinstance(tags, list):
                continue
            for tag in tags:
                if isinstance(tag, str) and tag.startswith(TAG_PREFIX):
                    trimmed = tag[len(TAG_PREFIX) :].strip()
                    if trimmed:
                        keys.add(trimmed)
    keys.update(registry.domain_keys(db, org_slug))
    return sorted(keys)
