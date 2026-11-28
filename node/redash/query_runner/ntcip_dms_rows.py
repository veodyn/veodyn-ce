from redash.query_runner import TYPE_INTEGER, TYPE_STRING
from redash.query_runner.connector_tables import to_fixed_table
from redash.query_runner.ntcip_dms_decode import (
    decode_dms_identity,
    decode_dms_message,
    decode_dms_status,
)

DECODE_FUNCS = {
    "dms_identity": decode_dms_identity,
    "dms_status": decode_dms_status,
    "dms_message": decode_dms_message,
}

RESOURCE_COLUMNS = {
    "dms_identity": [
        "device",
        "host",
        "sys_name",
        "sys_descr",
        "sign_type",
        "height_mm",
        "width_mm",
        "height_px",
        "width_px",
        "poll_status",
        "error",
    ],
    "dms_status": [
        "device",
        "host",
        "door_open",
        "door_open_raw",
        "error_status",
        "error_status_raw",
        "brightness_level",
        "brightness_levels_total",
        "poll_status",
        "error",
    ],
    "dms_message": [
        "device",
        "host",
        "message_multi",
        "message_text",
        "message_status",
        "message_status_raw",
        "message_source",
        "poll_status",
        "error",
    ],
}

RESOURCE_COLUMN_TYPES = {
    "dms_identity": {
        "device": TYPE_STRING,
        "host": TYPE_STRING,
        "sys_name": TYPE_STRING,
        "sys_descr": TYPE_STRING,
        "sign_type": TYPE_STRING,
        "height_mm": TYPE_INTEGER,
        "width_mm": TYPE_INTEGER,
        "height_px": TYPE_INTEGER,
        "width_px": TYPE_INTEGER,
        "poll_status": TYPE_STRING,
        "error": TYPE_STRING,
    },
    "dms_status": {
        "device": TYPE_STRING,
        "host": TYPE_STRING,
        "door_open": TYPE_STRING,
        "door_open_raw": TYPE_INTEGER,
        "error_status": TYPE_STRING,
        "error_status_raw": TYPE_INTEGER,
        "brightness_level": TYPE_INTEGER,
        "brightness_levels_total": TYPE_INTEGER,
        "poll_status": TYPE_STRING,
        "error": TYPE_STRING,
    },
    "dms_message": {
        "device": TYPE_STRING,
        "host": TYPE_STRING,
        "message_multi": TYPE_STRING,
        "message_text": TYPE_STRING,
        "message_status": TYPE_STRING,
        "message_status_raw": TYPE_INTEGER,
        "message_source": TYPE_STRING,
        "poll_status": TYPE_STRING,
        "error": TYPE_STRING,
    },
}


def blank_row(resource, device, poll_status, error):
    row = dict.fromkeys(RESOURCE_COLUMNS[resource], None)
    row["device"] = device["name"]
    row["host"] = device["host"]
    row["poll_status"] = poll_status
    row["error"] = error
    return row


def healthy_row(resource, device, values):
    row = blank_row(resource, device, "healthy", None)
    row.update(DECODE_FUNCS[resource](values))
    return row


def to_typed_table(resource, rows):
    return to_fixed_table(RESOURCE_COLUMNS[resource], RESOURCE_COLUMN_TYPES[resource], rows)
