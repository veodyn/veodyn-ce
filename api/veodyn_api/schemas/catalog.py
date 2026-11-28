from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class DatasetColumnOut(CamelModel):
    name: str
    type: str
    description: str | None = None


class DatasetFreshnessOut(CamelModel):
    last_updated_at: str
    status: Literal["fresh", "stale"]
    capture_id: str | None = None


class DatasetCoverageOut(CamelModel):
    start: str
    end: str


class DatasetOut(CamelModel):
    id: str
    name: str
    description: str
    domain: str | None
    schema_: list[DatasetColumnOut] = Field(alias="schema")
    freshness: DatasetFreshnessOut
    coverage: DatasetCoverageOut
    row_count: int
    sources: list[str]
    tags: list[str]
    sample_query_id: int | None
    origin: str = "capture"
    writable: bool = False


class HubCounterOut(CamelModel):
    label: str
    value: float
    unit: str | None = None
    delta: float | None = None
    delta_unit: str | None = None
    query_id: int | None = None
    kpi_id: str | None = None


class DomainHubOut(CamelModel):
    key: str
    label: str
    icon: str | None = None
    dataset_ids: list[str]
    dashboard_ids: list[int]
    counters: list[HubCounterOut]
