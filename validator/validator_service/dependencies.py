from __future__ import annotations

from dataclasses import dataclass

from fastapi import Request as FastAPIRequest
from gtfs_rt_validator.api import PreparedFeed

from validator_service.cache import PreparedFeedCache
from validator_service.entities import EntityIndex


def get_cache(request: FastAPIRequest) -> PreparedFeedCache[PreparedFeed]:
    cache: PreparedFeedCache[PreparedFeed] = request.app.state.cache
    return cache


def get_entity_cache(request: FastAPIRequest) -> PreparedFeedCache[EntityIndex]:
    cache: PreparedFeedCache[EntityIndex] = request.app.state.entity_cache
    return cache


@dataclass(frozen=True, slots=True)
class StaticLimits:
    fetch_timeout_seconds: float
    max_compressed_bytes: int
    max_uncompressed_bytes: int


def get_static_limits(request: FastAPIRequest) -> StaticLimits:
    limits: StaticLimits = request.app.state.static_limits
    return limits
