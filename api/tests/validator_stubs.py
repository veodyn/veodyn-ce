from typing import Any

NOTICES: list[Any] = [
    {
        "code": "E003",
        "severity": "ERROR",
        "title": "GTFS-rt trip_id does not exist in GTFS data",
        "totalNotices": 1,
        "sampleNotices": [{"prefix": "vehicle_id bus-2 trip_id GHOST"}],
    },
    {
        "code": "W009",
        "severity": "WARNING",
        "title": "schedule_relationship not populated",
        "totalNotices": 2,
        "sampleNotices": [{"prefix": "trip_id t1"}, {"prefix": "trip_id t2"}],
    },
]

RULES_RUN = ["E003", "W009"]


def notice(
    severity: str,
    *,
    code: str = "E003",
    samples: tuple[dict[str, Any], ...] | None = ({"prefix": "trip_id t1"},),
    total: int | None = None,
) -> dict[str, Any]:
    entry: dict[str, Any] = {"code": code, "severity": severity, "title": "t"}
    entry["totalNotices"] = total if total is not None else len(samples or ())
    if samples is not None:
        entry["sampleNotices"] = list(samples)
    return entry
