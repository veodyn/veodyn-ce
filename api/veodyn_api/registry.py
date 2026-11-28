from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from fastapi import APIRouter
from sqlalchemy.orm import Session

from veodyn_api.auth import Identity
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.schemas.catalog import HubCounterOut
from veodyn_api.services.clickhouse import ClickHouseClient

CounterProvider = Callable[[Session, str, str], list[HubCounterOut]]
"""(db, org_slug, domain_key) -> the counters this provider contributes."""

DomainKeyProvider = Callable[[Session, str], set[str]]
"""(db, org_slug) -> domain keys this provider knows about."""

DueQuery = Callable[[Session, datetime], Sequence[tuple[Any, ...]]]
"""(db, now) -> one argument tuple per piece of work that is due."""

TagWriteGuard = Callable[[Session, Identity, str], None]
"""(db, identity, object_id) -> nothing, or raises. See ObjectType."""


@dataclass(frozen=True)
class ObjectType:
    kind: str
    not_found: ErrorId
    taggable: bool
    favoritable: bool
    model: type[Any] | None
    authorize_tag_write: TagWriteGuard


@dataclass(frozen=True)
class ScheduledJob:
    name: str
    due: DueQuery
    run: Callable[..., None]
    job_id: Callable[..., str]


@dataclass(frozen=True)
class DatasetSource:
    table: str
    database: str
    name: str
    query_id: int = 0
    query_name: str = ""
    origin: str = "capture"
    shadows: str | None = None
    row_count: int | None = None
    description: str | None = None
    writable: bool = False


DatasetSourceProvider = Callable[[ClickHouseClient, str], Sequence[DatasetSource]]
"""(warehouse, default_database) -> the datasets this provider contributes."""


_ROUTERS: list[APIRouter] = []
_JOBS: list[ScheduledJob] = []
_OBJECT_TYPES: dict[str, ObjectType] = {}
_COUNTER_PROVIDERS: list[CounterProvider] = []
_DOMAIN_KEY_PROVIDERS: list[DomainKeyProvider] = []
_DATASET_SOURCE_PROVIDERS: list[DatasetSourceProvider] = []


def register_router(router: APIRouter) -> None:
    _ROUTERS.append(router)


def routers() -> tuple[APIRouter, ...]:
    return tuple(_ROUTERS)


def register_job(job: ScheduledJob) -> None:
    _JOBS.append(job)


def jobs() -> tuple[ScheduledJob, ...]:
    return tuple(_JOBS)


def register_object_type(descriptor: ObjectType) -> None:
    _OBJECT_TYPES[descriptor.kind] = descriptor


def object_kinds() -> tuple[str, ...]:
    return tuple(_OBJECT_TYPES)


def object_type(kind: str) -> ObjectType:
    descriptor = _OBJECT_TYPES.get(kind)
    if descriptor is None:
        raise ApiError(ErrorId.UNKNOWN_OBJECT_TYPE, f"there is no object type '{kind}' here", status_code=404)
    return descriptor


def taggable_type(kind: str) -> ObjectType:
    descriptor = object_type(kind)
    if not descriptor.taggable:
        raise ApiError(ErrorId.UNKNOWN_OBJECT_TYPE, f"'{kind}' does not carry tags here", status_code=404)
    return descriptor


def favoritable_type(kind: str) -> ObjectType:
    descriptor = object_type(kind)
    if not descriptor.favoritable:
        raise ApiError(ErrorId.UNKNOWN_OBJECT_TYPE, f"'{kind}' cannot be starred here", status_code=404)
    return descriptor


def favoritable_kinds() -> tuple[str, ...]:
    return tuple(kind for kind, descriptor in _OBJECT_TYPES.items() if descriptor.favoritable)


def register_counter_provider(provider: CounterProvider) -> None:
    _COUNTER_PROVIDERS.append(provider)


def counters(db: Session, org_slug: str, key: str) -> list[HubCounterOut]:
    return [counter for provider in _COUNTER_PROVIDERS for counter in provider(db, org_slug, key)]


def register_domain_key_provider(provider: DomainKeyProvider) -> None:
    _DOMAIN_KEY_PROVIDERS.append(provider)


def domain_keys(db: Session, org_slug: str) -> set[str]:
    keys: set[str] = set()
    for provider in _DOMAIN_KEY_PROVIDERS:
        keys.update(provider(db, org_slug))
    return keys


def register_dataset_source_provider(provider: DatasetSourceProvider) -> None:
    _DATASET_SOURCE_PROVIDERS.append(provider)


def dataset_sources(client: ClickHouseClient, default_database: str) -> list[DatasetSource]:
    return [source for provider in _DATASET_SOURCE_PROVIDERS for source in provider(client, default_database)]


@contextmanager
def restored_registries() -> Iterator[None]:
    saved_routers = list(_ROUTERS)
    saved_jobs = list(_JOBS)
    saved_object_types = dict(_OBJECT_TYPES)
    saved_counters = list(_COUNTER_PROVIDERS)
    saved_domain_keys = list(_DOMAIN_KEY_PROVIDERS)
    saved_dataset_sources = list(_DATASET_SOURCE_PROVIDERS)
    try:
        yield
    finally:
        _ROUTERS[:] = saved_routers
        _JOBS[:] = saved_jobs
        _OBJECT_TYPES.clear()
        _OBJECT_TYPES.update(saved_object_types)
        _COUNTER_PROVIDERS[:] = saved_counters
        _DOMAIN_KEY_PROVIDERS[:] = saved_domain_keys
        _DATASET_SOURCE_PROVIDERS[:] = saved_dataset_sources


@contextmanager
def empty_registries() -> Iterator[None]:
    with restored_registries():
        _ROUTERS.clear()
        _JOBS.clear()
        _OBJECT_TYPES.clear()
        _COUNTER_PROVIDERS.clear()
        _DOMAIN_KEY_PROVIDERS.clear()
        _DATASET_SOURCE_PROVIDERS.clear()
        yield
