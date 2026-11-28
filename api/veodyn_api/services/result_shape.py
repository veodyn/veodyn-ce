import logging
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)

WRAPPERS = ("Nullable(", "LowCardinality(")

NUMERIC_PREFIXES = ("Int", "UInt", "Float", "Decimal")
TIME_PREFIXES = ("Date", "DateTime")


@dataclass(frozen=True)
class ResultColumn:
    name: str
    type: str
    kind: str


def unwrap(declared: str) -> str:
    inner = declared.strip()
    changed = True
    while changed:
        changed = False
        for wrapper in WRAPPERS:
            if inner.startswith(wrapper) and inner.endswith(")"):
                inner = inner[len(wrapper) : -1].strip()
                changed = True
    return inner


def kind_of(declared: str) -> str:
    inner = unwrap(declared)
    if inner.startswith(TIME_PREFIXES):
        return "time"
    if inner.startswith("Bool"):
        return "bool"
    if inner.startswith(NUMERIC_PREFIXES):
        return "number"
    if inner.startswith("String") or inner.startswith("FixedString"):
        return "text"
    return "other"


def describe_result(client: Any, sql: str) -> tuple[ResultColumn, ...]:
    try:
        rows = client.query(f"DESCRIBE (\n{sql}\n)")
    except Exception:
        logger.info("could not describe a generated statement; the chart will fall back", exc_info=True)
        return ()
    columns = []
    for row in rows:
        name = row.get("name")
        declared = str(row.get("type") or "")
        if not isinstance(name, str) or not name:
            continue
        columns.append(ResultColumn(name=name, type=unwrap(declared), kind=kind_of(declared)))
    return tuple(columns)


def columns_named(columns: tuple[ResultColumn, ...]) -> set[str]:
    return {column.name for column in columns}
