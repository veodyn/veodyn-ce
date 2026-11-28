from __future__ import annotations

import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from typing import Generic, TypeVar

FeedT = TypeVar("FeedT")


class PrepareInProgress(Exception):
    def __init__(self, key: str) -> None:
        self.key = key
        super().__init__(f"a prepare for {key!r} is already in flight")


@dataclass(frozen=True, slots=True)
class _Entry(Generic[FeedT]):
    value: FeedT
    expires_at: float


class PreparedFeedCache(Generic[FeedT]):
    def __init__(
        self,
        prepare: Callable[[str], FeedT],
        *,
        max_size: int,
        ttl_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if max_size < 1:
            raise ValueError(f"max_size must be at least 1, got {max_size}")
        self._prepare = prepare
        self._max_size = max_size
        self._ttl_seconds = ttl_seconds
        self._clock = clock
        self._lock = threading.Lock()
        self._entries: OrderedDict[str, _Entry[FeedT]] = OrderedDict()
        self._preparing: set[str] = set()

    def get_prepared(self, key: str) -> FeedT:
        cached = self._fresh(key)
        if cached is not None:
            return cached
        self._start(key)
        try:
            value = self._prepare(key)
        except BaseException:
            self._finish(key)
            raise
        self._store(key, value)
        self._finish(key)
        return value

    def _fresh(self, key: str) -> FeedT | None:
        with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return None
            if entry.expires_at <= self._clock():
                del self._entries[key]
                return None
            self._entries.move_to_end(key)
            return entry.value

    def _start(self, key: str) -> None:
        with self._lock:
            if key in self._preparing:
                raise PrepareInProgress(key)
            self._preparing.add(key)

    def _finish(self, key: str) -> None:
        with self._lock:
            self._preparing.discard(key)

    def _store(self, key: str, value: FeedT) -> None:
        with self._lock:
            if key not in self._entries and len(self._entries) >= self._max_size:
                self._entries.popitem(last=False)
            self._entries[key] = _Entry(value, self._clock() + self._ttl_seconds)
            self._entries.move_to_end(key)
