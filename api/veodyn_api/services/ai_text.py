from typing import Any


def text_of(value: Any, limit: int = 500) -> str:
    return str(value or "").strip()[:limit]


def picked_id(value: Any) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) else None
