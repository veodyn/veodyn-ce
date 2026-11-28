from collections.abc import Iterator
from contextlib import contextmanager

_ENTITIES: dict[str, set[str]] = {}

VERSIONS_BY_STANDARD: dict[str, tuple[str, ...]] = {
    "gtfs-rt": ("2.0",),
    "gbfs": ("2.3", "3.0"),
}


def register_entity(entity: str, standard: str = "gtfs-rt") -> None:
    _ENTITIES.setdefault(standard, set()).add(entity)


def entities(standard: str) -> frozenset[str]:
    return frozenset(_ENTITIES.get(standard, set()))


def standards() -> frozenset[str]:
    return frozenset(_ENTITIES)


def is_registered(entity: str, standard: str) -> bool:
    return entity in _ENTITIES.get(standard, set())


register_entity("vehicle_positions", "gtfs-rt")
register_entity("stations", "gbfs")
register_entity("vehicles", "gbfs")


@contextmanager
def restored_entities() -> Iterator[None]:
    saved = {standard: set(names) for standard, names in _ENTITIES.items()}
    try:
        yield
    finally:
        _ENTITIES.clear()
        _ENTITIES.update(saved)
