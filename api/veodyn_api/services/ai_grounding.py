import logging
from dataclasses import dataclass, field
from typing import Any

from veodyn_api.errors import ApiError
from veodyn_api.schemas.catalog import DatasetOut
from veodyn_api.services.redash import RedashClient

TABLE_TYPE = "TABLE"

MAX_GROUNDED_DATASETS = 40


logger = logging.getLogger(__name__)


def bounded_datasets(datasets: list[DatasetOut]) -> tuple[DatasetOut, ...]:
    ordered = sorted(datasets, key=lambda dataset: dataset.freshness.last_updated_at, reverse=True)
    if len(ordered) > MAX_GROUNDED_DATASETS:
        dropped = [dataset.id for dataset in ordered[MAX_GROUNDED_DATASETS:]]
        logger.warning(
            "grounding kept the %d freshest datasets and dropped %d: %s",
            MAX_GROUNDED_DATASETS,
            len(dropped),
            ", ".join(dropped[:20]),
        )
    return tuple(ordered[:MAX_GROUNDED_DATASETS])


@dataclass(frozen=True)
class GroundedQuery:
    id: int
    name: str
    description: str
    tags: list[str]
    updated_at: str
    source: str = ""

    def as_prompt_row(self) -> dict[str, Any]:
        row: dict[str, Any] = {"id": self.id, "name": self.name}
        if self.description:
            row["about"] = self.description[:300]
        if self.tags:
            row["tags"] = self.tags
        if self.source:
            row["reads"] = self.source
        return row


@dataclass(frozen=True)
class QueryVisualization:
    id: int
    type: str
    options: dict[str, Any]


@dataclass(frozen=True)
class DashboardWidget:
    widget_id: int
    query_id: int
    query_name: str
    viz_id: int = 0
    viz_type: str = ""
    viz_options: dict[str, Any] = field(default_factory=dict)


def _text(value: Any, limit: int = 500) -> str:
    return str(value).strip()[:limit] if isinstance(value, str) else ""


def list_queries(redash: RedashClient, api_key: str, limit: int, sources: dict[int, str]) -> list[GroundedQuery]:
    rows = redash.list_tagged("queries", "", api_key=api_key, page_size=min(limit, 250))
    queries = [
        GroundedQuery(
            id=int(row["id"]),
            name=_text(row.get("name")) or f"Query {row['id']}",
            description=_text(row.get("description"), 1_000),
            tags=[_text(tag, 60) for tag in row.get("tags") or [] if isinstance(tag, str)],
            updated_at=_text(row.get("updated_at"), 64),
            source=sources.get(row.get("data_source_id") or 0, ""),
        )
        for row in rows
        if isinstance(row.get("id"), int)
    ]
    queries.sort(key=lambda query: query.updated_at, reverse=True)
    return queries[:limit]


def query_chart_config(redash: RedashClient, query_id: int, api_key: str) -> dict[str, Any] | None:
    payload = redash.get_query(query_id, api_key=api_key)
    for visualization in payload.get("visualizations") or []:
        if not isinstance(visualization, dict):
            continue
        viz_type = _text(visualization.get("type"))
        if not viz_type or viz_type == TABLE_TYPE:
            continue
        options = visualization.get("options")
        return {
            "type": viz_type,
            "name": _text(visualization.get("name")) or None,
            "options": options if isinstance(options, dict) else {},
        }
    return None


def default_visualization(options: tuple[QueryVisualization, ...]) -> QueryVisualization | None:
    return next((one for one in options if one.type != TABLE_TYPE), None) or next(iter(options), None)


def query_result_columns(redash: RedashClient, query_id: int, api_key: str) -> tuple[str, ...]:
    try:
        payload = redash.get_query(query_id, api_key=api_key)
        result_id = payload.get("latest_query_data_id")
        if not isinstance(result_id, int):
            return ()
        data = redash.get_query_result(result_id, api_key=api_key)
    except ApiError:
        logger.info("could not read the columns of query %s; the value column goes unchecked", query_id)
        return ()
    result = data.get("query_result")
    inner = result.get("data") if isinstance(result, dict) else None
    columns = inner.get("columns") if isinstance(inner, dict) else None
    if not isinstance(columns, list):
        return ()
    return tuple(str(column["name"]) for column in columns if isinstance(column, dict) and column.get("name"))


def dashboard_widgets(redash: RedashClient, dashboard_id: int, api_key: str) -> list[DashboardWidget]:
    payload = redash.get_dashboard(dashboard_id, api_key=api_key)
    widgets: list[DashboardWidget] = []
    for widget in payload.get("widgets") or []:
        if not isinstance(widget, dict):
            continue
        visualization = widget.get("visualization")
        if not isinstance(visualization, dict):
            continue
        query = visualization.get("query")
        if not isinstance(query, dict) or not isinstance(query.get("id"), int):
            continue
        widgets.append(
            DashboardWidget(
                widget_id=int(widget.get("id") or 0),
                query_id=int(query["id"]),
                query_name=_text(query.get("name")) or f"Query {query['id']}",
                viz_id=visualization["id"] if isinstance(visualization.get("id"), int) else 0,
                viz_type=_text(visualization.get("type"), 32),
                viz_options=options if isinstance(options := visualization.get("options"), dict) else {},
            )
        )
    return widgets


def query_visualizations(redash: RedashClient, query_id: int, api_key: str) -> tuple[QueryVisualization, ...]:
    payload = redash.get_query(query_id, api_key=api_key)
    found: list[QueryVisualization] = []
    for visualization in payload.get("visualizations") or []:
        if not isinstance(visualization, dict) or not isinstance(visualization.get("id"), int):
            continue
        options = visualization.get("options")
        found.append(
            QueryVisualization(
                id=int(visualization["id"]),
                type=_text(visualization.get("type"), 32) or TABLE_TYPE,
                options=options if isinstance(options, dict) else {},
            )
        )
    return tuple(found)
