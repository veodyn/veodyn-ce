from redash.query_runner import (
    TYPE_DATETIME,
    TYPE_FLOAT,
    TYPE_INTEGER,
    TYPE_STRING,
)

OK_COLOR_CODES = {"13", "1", "3", "2"}

STATIONS_COLUMNS = ("vds_id", "name", "route", "direction", "postmile", "lon", "lat")
STATIONS_COLUMN_TYPES = {
    "vds_id": TYPE_STRING,
    "name": TYPE_STRING,
    "route": TYPE_STRING,
    "direction": TYPE_STRING,
    "postmile": TYPE_FLOAT,
    "lon": TYPE_FLOAT,
    "lat": TYPE_FLOAT,
}

READINGS_COLUMNS = (
    "vds_id",
    "status",
    "color_code",
    "speed_mph",
    "volume_per_30s",
    "good_lanes_pct",
    "observed_at",
)
READINGS_COLUMN_TYPES = {
    "vds_id": TYPE_STRING,
    "status": TYPE_STRING,
    "color_code": TYPE_STRING,
    "speed_mph": TYPE_FLOAT,
    "volume_per_30s": TYPE_INTEGER,
    "good_lanes_pct": TYPE_FLOAT,
    "observed_at": TYPE_DATETIME,
}

RESOURCE_COLUMNS = {"stations": STATIONS_COLUMNS, "readings": READINGS_COLUMNS}
RESOURCE_COLUMN_TYPES = {"stations": STATIONS_COLUMN_TYPES, "readings": READINGS_COLUMN_TYPES}


def _to_float(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _to_int(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def reading_row(raw, observed_at):
    color_code = raw["color_code"]
    return {
        "vds_id": raw["vds_id"],
        "status": "ok" if color_code in OK_COLOR_CODES else "no_data",
        "color_code": color_code,
        "speed_mph": _to_float(raw["speed"]),
        "volume_per_30s": _to_int(raw["volume"]),
        "good_lanes_pct": _to_float(raw["good_lanes"]),
        "observed_at": observed_at,
    }
