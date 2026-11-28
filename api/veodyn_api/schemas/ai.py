from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class AiDatasetColumnIn(CamelModel):
    name: str = Field(max_length=255)
    type: str = Field(max_length=128)
    description: str | None = Field(default=None, max_length=4_000)


class AiDatasetIn(CamelModel):
    table: str = Field(max_length=255)
    columns: list[AiDatasetColumnIn] = Field(max_length=500)


class GenerateSqlIn(CamelModel):
    prompt: str = Field(min_length=1, max_length=10_000)
    dataset: AiDatasetIn
    current_sql: str | None = Field(default=None, max_length=50_000)


class GenerateSqlOut(CamelModel):
    sql: str
    rationale: str


class NewQueryProposalOut(CamelModel):
    name: str
    description: str
    sql: str
    dataset_table: str
    viz_choice_id: str
    viz_options: dict[str, Any]


class OutlineSectionOut(CamelModel):
    id: str
    title: str
    intent: str
    source_query_id: int | None
    new_query: NewQueryProposalOut | None
    suggested: bool
    enabled: bool

    @model_validator(mode="after")
    def _not_both_sources(self) -> "OutlineSectionOut":
        if self.source_query_id is not None and self.new_query is not None:
            raise ValueError("a section names an existing query or writes one, not both")
        return self


class ReportOutlineOut(CamelModel):
    goal: str
    sections: list[OutlineSectionOut]
