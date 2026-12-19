from redash.query_runner import TYPE_BOOLEAN, TYPE_FLOAT, TYPE_INTEGER, TYPE_STRING

DEFAULT_SAMPLE_SECONDS = 8
MAX_SAMPLE_SECONDS = 30
DEFAULT_EARLY_SECONDS = 60
DEFAULT_LATE_SECONDS = 300

EMPTY_COLUMNS = {
    "vehicle_positions": {
        "vehicle_id": TYPE_STRING,
        "trip_id": TYPE_STRING,
        "route_id": TYPE_STRING,
        "line": TYPE_STRING,
        "latitude": TYPE_FLOAT,
        "longitude": TYPE_FLOAT,
        "bearing": TYPE_FLOAT,
        "speed": TYPE_FLOAT,
        "direction_id": TYPE_INTEGER,
        "timestamp": TYPE_STRING,
        "label": TYPE_STRING,
    },
    "trip_updates": {
        "trip_id": TYPE_STRING,
        "route_id": TYPE_STRING,
        "line": TYPE_STRING,
        "direction_id": TYPE_INTEGER,
        "vehicle_id": TYPE_STRING,
        "stop_id": TYPE_STRING,
        "stop_sequence": TYPE_INTEGER,
        "arrival_delay": TYPE_INTEGER,
        "departure_delay": TYPE_INTEGER,
        "arrival_time": TYPE_STRING,
        "departure_time": TYPE_STRING,
        "trip_schedule_relationship": TYPE_STRING,
        "stop_schedule_relationship": TYPE_STRING,
        "timestamp": TYPE_STRING,
        "on_time": TYPE_BOOLEAN,
        "label": TYPE_STRING,
    },
    "service_alerts": {
        "alert_id": TYPE_STRING,
        "cause": TYPE_STRING,
        "effect": TYPE_STRING,
        "severity_level": TYPE_STRING,
        "header": TYPE_STRING,
        "description": TYPE_STRING,
        "url": TYPE_STRING,
        "active_from": TYPE_STRING,
        "active_to": TYPE_STRING,
        "informed_route_ids": TYPE_STRING,
        "informed_stop_ids": TYPE_STRING,
    },
}

RESOURCES = {
    "vehicle_positions": {
        "doc_params": [
            "routes (optional): string - comma separated route ids to subscribe to, "
            "substituted into {routes} in the feed URL",
            "sample_seconds (optional): number - websocket feeds only, how long to sample before "
            f"returning (default {DEFAULT_SAMPLE_SECONDS}, capped at {MAX_SAMPLE_SECONDS}); "
            "HTTP protobuf feeds are a single snapshot and ignore this",
        ],
        "doc_returns": [
            "vehicle_id: string",
            "trip_id: string, or null when the feed sets none",
            "route_id: string",
            "line: string",
            "latitude: float",
            "longitude: float",
            "bearing: float",
            "speed: float",
            "direction_id: integer",
            "timestamp: string (UTC, from the vehicle feed)",
            "label: string, the rider-facing vehicle label (fleet number) from the vehicle descriptor, "
            "or null when the feed sets none",
        ],
        "example": '{"resource": "vehicle_positions", "params": {"routes": "1,2"}}',
    },
    "trip_updates": {
        "doc_params": [
            "routes (optional): string - comma separated route ids, substituted into {routes} "
            "in the Trip updates URL",
            f"early_seconds (optional): number >= 0 - on-time window, negative delay side (default {DEFAULT_EARLY_SECONDS})",
            f"late_seconds (optional): number >= 0 - on-time window, positive delay side (default {DEFAULT_LATE_SECONDS})",
        ],
        "doc_returns": [
            "trip_id: string",
            "route_id: string",
            "line: string",
            "direction_id: integer, or null when unset",
            "vehicle_id: string",
            "stop_id: string",
            "stop_sequence: integer, or null when unset",
            "arrival_delay: integer seconds, or null when not reported",
            "departure_delay: integer seconds, or null when not reported",
            "arrival_time: string (UTC), or null when not reported",
            "departure_time: string (UTC), or null when not reported",
            "trip_schedule_relationship: string (enum name, e.g. SCHEDULED, CANCELED)",
            "stop_schedule_relationship: string (enum name, e.g. SCHEDULED, SKIPPED, NO_DATA, UNSCHEDULED)",
            "timestamp: string (UTC, from the trip update), or null when unset",
            "on_time: boolean, or null when neither delay is reported, when stop_schedule_relationship is "
            "not SCHEDULED, or when trip_schedule_relationship is CANCELED",
            "label: string, the rider-facing vehicle label (fleet number) from the trip update's vehicle "
            "descriptor, or null when the feed sets none",
        ],
        "example": (
            '{"resource": "trip_updates", "params": {"routes": "1,2", "early_seconds": 60, "late_seconds": 300}}'
        ),
    },
    "service_alerts": {
        "doc_params": [
            "routes (optional): string - comma separated route ids, substituted into {routes} "
            "in the Service alerts URL",
        ],
        "doc_returns": [
            "alert_id: string",
            "cause: string (enum name, e.g. UNKNOWN_CAUSE, ACCIDENT)",
            "effect: string (enum name, e.g. UNKNOWN_EFFECT, DETOUR)",
            "severity_level: string (enum name, or null when unset)",
            "header: string",
            "description: string",
            "url: string",
            "active_from: string (UTC, earliest active period start, or null)",
            "active_to: string (UTC, latest active period end, or null if any period is open-ended)",
            "informed_route_ids: string (comma joined, sorted, unique)",
            "informed_stop_ids: string (comma joined, sorted, unique)",
        ],
        "example": '{"resource": "service_alerts"}',
    },
}
