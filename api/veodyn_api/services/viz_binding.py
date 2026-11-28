import logging
from typing import Any

from veodyn_api.schemas.public_viz_options import sanitize_viz_options
from veodyn_api.services.result_shape import ResultColumn, columns_named

logger = logging.getLogger(__name__)

COLUMN_KEYS: dict[str, tuple[str, ...]] = {
    "COUNTER": ("counterColName", "targetColName"),
    "MAP": ("latColName", "lonColName", "classify"),
    "CHOROPLETH": ("keyColumn", "valueColumn", "geometryColumn"),
    "PIVOT": ("rowField", "colField", "valueField"),
    "FUNNEL": ("stepColumn", "valueColumn"),
    "COHORT": ("dateColumn", "stageColumn", "totalColumn", "valueColumn"),
    "SUNBURST_SEQUENCE": ("valueColumn",),
    "WORD_CLOUD": ("column", "frequenciesColumn"),
}

MAPPING_TYPES = ("CHART", "HEATMAP", "BOXPLOT", "SANKEY")

SCATTER = "chart-scatter"
SERIES_SHAPES = ("chart-line", "chart-area", "chart-bar")


def _drop_unknown(viz_type: str, options: dict[str, Any], known: set[str]) -> dict[str, Any]:
    out = dict(options)
    for key in COLUMN_KEYS.get(viz_type, ()):
        if key in out and out[key] not in known:
            logger.info("dropping %s.%s: the statement returns no column called %r", viz_type, key, out[key])
            del out[key]
    if viz_type in MAPPING_TYPES and isinstance(out.get("columnMapping"), dict):
        mapping = {name: role for name, role in out["columnMapping"].items() if name in known}
        if mapping:
            out["columnMapping"] = mapping
        else:
            del out["columnMapping"]
    if viz_type == "DETAILS" and isinstance(out.get("columns"), list):
        out["columns"] = [name for name in out["columns"] if name in known]
    if viz_type == "TABLE" and isinstance(out.get("columns"), list):
        out["columns"] = [one for one in out["columns"] if isinstance(one, dict) and one.get("name") in known]
    return out


def infer_mapping(shape: str, columns: tuple[ResultColumn, ...]) -> dict[str, str]:
    if not columns:
        return {}
    measures = [column for column in columns if column.kind == "number"]
    times = [column for column in columns if column.kind == "time"]
    texts = [column for column in columns if column.kind not in ("number", "time")]

    if shape == SCATTER:
        if len(measures) < 2:
            return {}
        return {measures[0].name: "x", measures[1].name: "y"}

    x = times[0] if times else (texts[0] if texts else None)
    if x is None or not measures:
        return {}
    mapping = {x.name: "x"}
    remaining = [column for column in texts if column.name != x.name]
    if shape in SERIES_SHAPES and len(measures) == 1 and len(remaining) == 1:
        mapping[remaining[0].name] = "series"
    for measure in measures:
        mapping[measure.name] = "y"
    return mapping


def bind_options(
    viz_type: str, shape: str, options: dict[str, Any], columns: tuple[ResultColumn, ...]
) -> dict[str, Any]:
    bound = _drop_unknown(viz_type, sanitize_viz_options(viz_type, options), columns_named(columns))
    if viz_type == "CHART" and not bound.get("columnMapping"):
        mapping = infer_mapping(shape, columns)
        if mapping:
            bound["columnMapping"] = mapping
        else:
            bound.pop("columnMapping", None)
    return bound
