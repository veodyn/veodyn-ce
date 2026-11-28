import json
from functools import lru_cache
from importlib.resources import files
from typing import Any

from veodyn_api.services import published_feed_registry


def timezones_for(standard: str) -> tuple[str, ...]:
    return _gbfs_timezones() if standard == "gbfs" else ()


@lru_cache(maxsize=1)
def _gbfs_timezones() -> tuple[str, ...]:
    accepted: set[str] | None = None
    for version in published_feed_registry.VERSIONS_BY_STANDARD.get("gbfs", ()):
        declared = _timezone_enum(version)
        if declared is None:
            return ()
        accepted = declared if accepted is None else accepted & declared
    return tuple(sorted(accepted or ()))


def _timezone_enum(version: str) -> set[str] | None:
    path = files("gbfs_validator") / "data" / "schemas" / f"v{version}" / "system_information.json"
    try:
        schema: Any = json.loads(path.read_text(encoding="utf-8"))
        declared = schema["properties"]["data"]["properties"]["timezone"]["enum"]
    except (OSError, KeyError, TypeError, ValueError):
        return None
    return {str(name) for name in declared}
