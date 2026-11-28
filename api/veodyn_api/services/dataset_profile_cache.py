import threading
import time
from typing import Any

from veodyn_api.schemas.catalog import DatasetOut
from veodyn_api.services.dataset_profile import DatasetProfile, profile_dataset

PROFILE_TTL_SECONDS = 300

MAX_CACHED_PROFILES = 32

_cache: dict[str, tuple[float, DatasetProfile]] = {}

_cache_lock = threading.Lock()


def clear_profile_cache() -> None:
    with _cache_lock:
        _cache.clear()


def cached_profile(client: Any, dataset: DatasetOut) -> DatasetProfile | None:
    now = time.monotonic()
    with _cache_lock:
        hit = _cache.get(dataset.id)
    if hit is not None and now - hit[0] < PROFILE_TTL_SECONDS:
        return hit[1]

    profile = profile_dataset(client, dataset)
    if profile is None:
        return None

    with _cache_lock:
        if dataset.id not in _cache and len(_cache) >= MAX_CACHED_PROFILES:
            _cache.pop(min(_cache, key=lambda key: _cache[key][0]), None)
        _cache[dataset.id] = (now, profile)
    return profile
