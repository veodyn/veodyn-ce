from typing import Literal

from pydantic import ConfigDict

from veodyn_api.schemas.catalog import CamelModel


class CaptureOut(CamelModel):
    model_config = ConfigDict(
        json_schema_extra={
            "description": """One upstream capture, as the Captures board reads it.

A capture here IS a scheduled Redash query that captures into the historical
warehouse, so the id is the table it captures into and it matches the
dataset of the same id one to one. That is structural rather than a
convention worth breaking: `get_or_create_table_name` keys the registry on
query_id and hands back exactly one table, so `dataset_count` cannot be
anything but 1 while that holds."""
        }
    )
    id: str
    name: str
    source: str
    cadence: str
    cadence_source: Literal["declared", "schedule", "none"]
    expected_interval_seconds: int | None
    alert_id: int | None
    last_received_at: str
    status: Literal["fresh", "stale"]
    dataset_count: int
