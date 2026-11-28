from typing import Literal

from pydantic import ConfigDict, Field, field_validator, model_validator

from veodyn_api.schemas.catalog import CamelModel
from veodyn_api.services import publish_produce, published_feed_registry
from veodyn_api.services.gbfs_serializer import check_system_info

PG_INT_MAX = 2_147_483_647


RESERVED_SLUGS = frozenset({"capabilities"})


class PublishedFeedIn(CamelModel):
    model_config = ConfigDict(
        json_schema_extra={
            "description": """A declaration that one query publishes one standard feed.

The whole binding on every write, PUT rather than PATCH, because every field
here is an input to the same question ("what will this feed contain, and
what is it checked against"), and a partial edit would leave the caller
guessing which of the untouched fields the revision bump now covers."""
        }
    )
    slug: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9][a-z0-9-]*$")
    query_id: int | None = Field(default=None, gt=0, le=PG_INT_MAX)
    standard: Literal["gtfs-rt", "gbfs"]
    version: str = Field(min_length=1)
    entity: str = Field(min_length=1)
    static_gtfs_ref: str | None = None
    system_info: dict[str, str] | None = None
    source_column: str | None = None
    column_map: dict[str, str]
    on_error: Literal["block", "last_good"] = "block"
    last_good_max_age_seconds: int | None = Field(default=None, gt=0, le=PG_INT_MAX)
    retire_on_failure: bool = False
    visibility: Literal["private", "public"] = "private"

    @field_validator("slug")
    @classmethod
    def _slug_is_not_a_reserved_segment(cls, value: str) -> str:
        if value in RESERVED_SLUGS:
            reserved = ", ".join(sorted(RESERVED_SLUGS))
            raise ValueError(
                f"{value!r} is a reserved name on this collection and cannot be a feed slug; reserved: {reserved}"
            )
        return value

    @model_validator(mode="after")
    def _shape_matches_standard(self) -> "PublishedFeedIn":
        versions = published_feed_registry.VERSIONS_BY_STANDARD[self.standard]
        if self.version not in versions:
            raise ValueError(
                f"version {self.version!r} is not supported for {self.standard}; supported: {', '.join(versions)}"
            )
        if not published_feed_registry.is_registered(self.entity, self.standard):
            supported = ", ".join(sorted(published_feed_registry.entities(self.standard))) or "(none registered)"
            raise ValueError(
                f"{self.entity!r} is not a supported entity in this deployment for {self.standard}; "
                f"this deployment supports: {supported}"
            )
        needs = publish_produce.needs_for(self.standard, self.entity)
        if needs.query != (self.query_id is not None):
            raise ValueError(
                f"{self.entity!r} is built from a query result under {self.standard}, so this binding needs a query"
                if needs.query
                else f"{self.entity!r} is not built from a query result under {self.standard}, "
                "so this binding cannot name one"
            )
        if not needs.column_map and self.column_map:
            raise ValueError(
                f"{self.entity!r} maps no query columns under {self.standard}, so this binding cannot carry a "
                "column map"
            )
        if self.static_gtfs_ref is not None and not self.static_gtfs_ref.strip():
            self.static_gtfs_ref = None
        if needs.static_reference != (self.static_gtfs_ref is not None):
            raise ValueError(
                f"{self.entity!r} under {self.standard} requires a static GTFS reference"
                if needs.static_reference
                else f"{self.entity!r} under {self.standard} cannot carry a static GTFS reference"
            )
        if (self.standard == "gbfs") != (self.system_info is not None):
            raise ValueError("a gbfs feed requires system information, and a gtfs-rt feed cannot carry it")
        if self.system_info is not None:
            problems = check_system_info(self.version, self.system_info)
            if problems:
                raise ValueError("; ".join(problems))
        return self

    @model_validator(mode="after")
    def _cap_matches_mode(self) -> "PublishedFeedIn":
        has_cap = self.last_good_max_age_seconds is not None
        if (self.on_error == "last_good") != has_cap:
            raise ValueError("last_good requires last_good_max_age_seconds, and block forbids it")
        return self

    @model_validator(mode="after")
    def _retirement_and_last_good_are_not_both_asked_for(self) -> "PublishedFeedIn":
        if self.on_error == "last_good" and self.retire_on_failure:
            raise ValueError(
                "last_good and retireOnFailure contradict each other: retiring the served artifact clears the "
                "pointer the age cap would serve from, so nothing is left to serve for the bounded age. "
                "Choose block with retireOnFailure, or last_good without it"
            )
        return self

    @model_validator(mode="after")
    def _an_entity_whose_rows_can_be_withdrawn_may_not_be_bound_without_retirement(self) -> "PublishedFeedIn":
        needs = publish_produce.needs_for(self.standard, self.entity)
        if needs.retirement_on_failure and publish_produce.keeps_a_stale_artifact(
            on_error=self.on_error, retire_on_failure=self.retire_on_failure
        ):
            raise ValueError(publish_produce.retirement_is_not_optional_error(self.standard, self.entity))
        return self


class PublishedFeedOut(CamelModel):
    slug: str
    revision: int
    query_id: int | None
    standard: str
    version: str
    entity: str
    static_gtfs_ref: str | None
    system_info: dict[str, str] | None
    source_column: str | None
    column_map: dict[str, str]
    on_error: str
    last_good_max_age_seconds: int | None
    retire_on_failure: bool
    visibility: str
    binding_state: str


class FindingOut(CamelModel):
    model_config = ConfigDict(
        json_schema_extra={
            "description": """One validator finding, flattened to one exported occurrence.

`services/finding_json.py` already stores these camelCased, because that
column is served verbatim. CamelModel's `populate_by_name` accepts either
spelling, so this validates straight off the stored JSONB."""
        }
    )
    rule_id: str
    severity: str
    title: str
    locator: str
    occurrence_count: int = 0


class PublishAttemptOut(CamelModel):
    model_config = ConfigDict(
        json_schema_extra={
            "description": """One attempt, without the bytes it produced.

`feed_bytes` is absent on purpose rather than by omission. It is the served
artifact, and a list endpoint that carried it would move megabytes per row
to render a status word."""
        }
    )
    attempt_id: int
    binding_revision: int
    query_result_id: int | None
    decision: str
    reason: str
    findings: list[FindingOut]
    enabled_rules: list[str]
    is_current: bool
    created_at: str
