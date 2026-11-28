from collections.abc import Iterable

RESERVED_PREFIX = "domain:"

MAX_TAG_LENGTH = 100
MAX_TAGS_PER_OBJECT = 50


def normalize(raw: str) -> str:
    return " ".join(raw.split()).lower()


def normalize_all(raw: Iterable[str]) -> list[str]:
    return sorted({normalized for normalized in (normalize(tag) for tag in raw) if normalized})


def is_reserved(tag: str) -> bool:
    return tag.startswith(RESERVED_PREFIX)


def reserved_in(tags: Iterable[str]) -> list[str]:
    return [tag for tag in tags if is_reserved(tag)]


def too_long_in(tags: Iterable[str]) -> list[str]:
    return [tag for tag in tags if len(tag) > MAX_TAG_LENGTH]
