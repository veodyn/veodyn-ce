from collections import namedtuple

from redash.query_runner import (
    TYPE_BOOLEAN,
    TYPE_DATETIME,
    TYPE_FLOAT,
    TYPE_INTEGER,
    TYPE_STRING,
)

__all__ = ["ENUMERATIONS", "RESOURCE_COLUMNS", "RESOURCE_COLUMN_TYPES", "Enumeration"]

Enumeration = namedtuple("Enumeration", "values integers")

ENUMERATIONS = {
    "Device-type": Enumeration(
        (
            "detector",
            "cctv camera",
            "dynamic message sign",
            "environmental sensor station",
            "gate",
            "highway advisory radio",
            "lane control signal",
            "ramp meter",
            "signal controller",
            "signal section",
            "video switch",
            "other",
        ),
        (1, 12),
    ),
    "Device-information-type": Enumeration(
        (
            "device inventory",
            "device status",
            "device schedule",
            "device plan",
            "device maintenance history",
            "device data",
            "device metadata",
            "message appearance",
            "device font table",
            "other",
        ),
        (1, 10),
    ),
    "Event-request-focus": Enumeration(
        (
            "specific events",
            "specific response plans",
            "all current events",
            "all event updates",
            "all response plans",
            "other",
        ),
        (1, 6),
    ),
    "Event-severity": Enumeration(("none", "minor", "major", "natural disaster", "other"), (1, 5)),
    "Event-category": Enumeration(("planned", "current", "forecast"), (1, 3)),
    "Link-direction": Enumeration(
        (
            "any other",
            "n",
            "ne",
            "e",
            "se",
            "s",
            "sw",
            "w",
            "nw",
            "not directional",
            "positive direction",
            "negative direction",
            "both directions",
            "other",
        ),
        (0, 13),
    ),
    "Device-operational-status": Enumeration(
        ("on", "off", "out of service", "unavailable", "unknown", "marginal", "failed", "other"),
        (1, 8),
    ),
    "Event-incident-status": Enumeration(
        (
            "planned",
            "forecast",
            "contingency plan",
            "response plan activated",
            "reported",
            "confirmed",
            "responding",
            "current",
            "updated",
            "clearing",
            "ended",
            "delete",
            "cancelled",
            "postponed",
            "reopened",
            "new",
            "other",
        ),
        (1, 17),
    ),
}

RESOURCE_COLUMNS = {
    "dms_inventory": [
        "device_id",
        "device_name",
        "device_type",
        "roadway",
        "direction",
        "latitude",
        "longitude",
        "latitude_raw",
        "longitude_raw",
    ],
    "dms_status": [
        "device_id",
        "oper_status",
        "current_message",
        "beacon_on",
        "last_update",
    ],
    "events": [
        "event_id",
        "event_type",
        "event_type_code",
        "severity",
        "status",
        "description",
        "descriptions",
        "locations",
        "update_times",
        "roadway",
        "direction",
        "latitude",
        "longitude",
        "latitude_raw",
        "longitude_raw",
        "start_time",
        "update_time",
    ],
}

_COORDINATES = {
    "latitude": TYPE_FLOAT,
    "longitude": TYPE_FLOAT,
    "latitude_raw": TYPE_INTEGER,
    "longitude_raw": TYPE_INTEGER,
}

RESOURCE_COLUMN_TYPES = {
    "dms_inventory": {
        "device_id": TYPE_STRING,
        "device_name": TYPE_STRING,
        "device_type": TYPE_STRING,
        "roadway": TYPE_STRING,
        "direction": TYPE_STRING,
        **_COORDINATES,
    },
    "dms_status": {
        "device_id": TYPE_STRING,
        "oper_status": TYPE_STRING,
        "current_message": TYPE_STRING,
        "beacon_on": TYPE_BOOLEAN,
        "last_update": TYPE_DATETIME,
    },
    "events": {
        "event_id": TYPE_STRING,
        "event_type": TYPE_STRING,
        "event_type_code": TYPE_STRING,
        "severity": TYPE_STRING,
        "status": TYPE_STRING,
        "description": TYPE_STRING,
        "descriptions": TYPE_STRING,
        "locations": TYPE_STRING,
        "update_times": TYPE_STRING,
        "roadway": TYPE_STRING,
        "direction": TYPE_STRING,
        **_COORDINATES,
        "start_time": TYPE_DATETIME,
        "update_time": TYPE_DATETIME,
    },
}
