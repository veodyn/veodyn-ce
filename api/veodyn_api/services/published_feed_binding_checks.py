from dataclasses import dataclass

from veodyn_api.services import gbfs_serializer, gtfs_rt_serializer

_VOCABULARIES: dict[str, tuple[dict[str, frozenset[str]], dict[str, frozenset[str]]]] = {
    "gtfs-rt": (gtfs_rt_serializer.REQUIRED_FIELDS, gtfs_rt_serializer.SUPPORTED_FIELDS),
    "gbfs": (gbfs_serializer.REQUIRED_FIELDS, gbfs_serializer.SUPPORTED_FIELDS),
}


@dataclass(frozen=True)
class BindingCheck:
    state: str
    problems: tuple[str, ...]


def check_column_map(
    standard: str,
    entity: str,
    column_map: dict[str, str],
    result_columns: tuple[str, ...],
) -> BindingCheck:
    required_by_entity, supported_by_entity = _VOCABULARIES.get(standard, ({}, {}))
    required = required_by_entity.get(entity)
    supported = supported_by_entity.get(entity)
    if required is None or supported is None:
        known = ", ".join(sorted(set(required_by_entity) & set(supported_by_entity))) or "(none)"
        return BindingCheck("invalid", (f"entity {entity!r} is not supported for {standard} (have: {known})",))

    problems: list[str] = []

    missing = sorted(required - set(column_map))
    problems.extend(f"required field {field!r} is not mapped" for field in missing)

    unknown_fields = sorted(set(column_map) - supported)
    problems.extend(f"field {field!r} is not written for entity {entity!r}" for field in unknown_fields)

    if problems:
        return BindingCheck("invalid", tuple(problems))

    if not result_columns:
        return BindingCheck("unvalidated", ())

    known_columns = set(result_columns)
    unknown = sorted({column for column in column_map.values() if column not in known_columns})
    problems.extend(f"column {column!r} is not returned by the query" for column in unknown)

    if problems:
        return BindingCheck("invalid", tuple(problems))
    return BindingCheck("ok", ())
