from pysnmp.proto.rfc1905 import NoSuchInstance, NoSuchObject

_PYSNMP_SENTINELS = (NoSuchObject, NoSuchInstance)

OIDS = {
    "sys_name": "1.3.6.1.2.1.1.5.0",
    "sys_descr": "1.3.6.1.2.1.1.1.0",
    "dms_sign_type": "1.3.6.1.4.1.1206.4.2.3.1.2.0",
    "dms_sign_height": "1.3.6.1.4.1.1206.4.2.3.1.3.0",
    "dms_sign_width": "1.3.6.1.4.1.1206.4.2.3.1.4.0",
    "vms_sign_height_pixels": "1.3.6.1.4.1.1206.4.2.3.2.3.0",
    "vms_sign_width_pixels": "1.3.6.1.4.1.1206.4.2.3.2.4.0",
    "dms_stat_door_open": "1.3.6.1.4.1.1206.4.2.3.9.6.0",
    "short_error_status": "1.3.6.1.4.1.1206.4.2.3.9.7.1.0",
    "dms_illum_bright_level_status": "1.3.6.1.4.1.1206.4.2.3.7.5.0",
    "dms_illum_num_bright_levels": "1.3.6.1.4.1.1206.4.2.3.7.4.0",
    "dms_msg_table_source": "1.3.6.1.4.1.1206.4.2.3.6.5.0",
    "dms_message_multi_string": "1.3.6.1.4.1.1206.4.2.3.5.8.1.3.5.1",
    "dms_message_status": "1.3.6.1.4.1.1206.4.2.3.5.8.1.9.5.1",
}

RESOURCE_FIELDS = {
    "dms_identity": [
        "sys_name",
        "sys_descr",
        "dms_sign_type",
        "dms_sign_height",
        "dms_sign_width",
        "vms_sign_height_pixels",
        "vms_sign_width_pixels",
    ],
    "dms_status": [
        "dms_stat_door_open",
        "short_error_status",
        "dms_illum_bright_level_status",
        "dms_illum_num_bright_levels",
    ],
    "dms_message": [
        "dms_msg_table_source",
        "dms_message_multi_string",
        "dms_message_status",
    ],
}

SIGN_TYPE_NAMES = {
    1: "other",
    2: "bos",
    3: "cms",
    4: "vmsChar",
    5: "vmsLine",
    6: "vmsFull",
    129: "portableOther",
    130: "portableBOS",
    131: "portableCMS",
    132: "portableVMSChar",
    133: "portableVMSLine",
    134: "portableVMSFull",
}

MESSAGE_STATUS_NAMES = {
    1: "notUsed",
    2: "modifying",
    3: "validating",
    4: "valid",
    5: "error",
    6: "modifyReq",
    7: "validateReq",
    8: "notUsedReq",
}

SHORT_ERROR_STATUS_BITS = [
    (1, "communications_error"),
    (2, "power_error"),
    (3, "attached_device_error"),
    (4, "lamp_error"),
    (5, "pixel_error"),
    (6, "photocell_error"),
    (7, "message_error"),
    (8, "controller_error"),
    (9, "temperature_warning"),
    (10, "climate_control_error"),
    (11, "critical_temperature_error"),
    (12, "drum_rotor_error"),
    (13, "door_open"),
    (14, "humidity_warning"),
]


def _is_missing(value):
    if value is None:
        return True
    return isinstance(value, _PYSNMP_SENTINELS)


def _decode_int(value):
    if _is_missing(value):
        return None
    return int(value)


def _decode_str(value):
    if _is_missing(value):
        return None
    return str(value)


def decode_sign_type(value):
    raw = _decode_int(value)
    if raw is None:
        return None
    return SIGN_TYPE_NAMES.get(raw, f"unknown({raw})")


def decode_message_status(value):
    raw = _decode_int(value)
    if raw is None:
        return None
    return MESSAGE_STATUS_NAMES.get(raw, f"unknown({raw})")


def decode_door_open(value):
    raw = _decode_int(value)
    if raw is None:
        return None
    return [bit for bit in range(8) if raw & (1 << bit)]


def decode_short_error_status(value):
    raw = _decode_int(value)
    if raw is None:
        return None
    return [name for bit, name in SHORT_ERROR_STATUS_BITS if raw & (1 << bit)]


def _render_multi_tag(tag_content):
    lowered = tag_content.lower()
    if lowered.startswith("nl"):
        return "\n"
    if lowered.startswith("np"):
        return "\f"
    return ""


def decode_multi(raw):
    if raw is None:
        return None

    parts = []
    in_tag = False
    tag_chars = []
    for ch in raw:
        if ch == "[":
            if in_tag:
                return None
            in_tag = True
            tag_chars = []
        elif ch == "]":
            if not in_tag:
                return None
            in_tag = False
            rendered = _render_multi_tag("".join(tag_chars))
            if rendered:
                parts.append(rendered)
        elif in_tag:
            tag_chars.append(ch)
        else:
            parts.append(ch)

    if in_tag:
        return None
    return "".join(parts)


def decode_dms_identity(values):
    return {
        "sys_name": _decode_str(values.get("sys_name")),
        "sys_descr": _decode_str(values.get("sys_descr")),
        "sign_type": decode_sign_type(values.get("dms_sign_type")),
        "height_mm": _decode_int(values.get("dms_sign_height")),
        "width_mm": _decode_int(values.get("dms_sign_width")),
        "height_px": _decode_int(values.get("vms_sign_height_pixels")),
        "width_px": _decode_int(values.get("vms_sign_width_pixels")),
    }


def decode_dms_status(values):
    door_raw = values.get("dms_stat_door_open")
    error_raw = values.get("short_error_status")
    return {
        "door_open": decode_door_open(door_raw),
        "door_open_raw": _decode_int(door_raw),
        "error_status": decode_short_error_status(error_raw),
        "error_status_raw": _decode_int(error_raw),
        "brightness_level": _decode_int(values.get("dms_illum_bright_level_status")),
        "brightness_levels_total": _decode_int(values.get("dms_illum_num_bright_levels")),
    }


def decode_dms_message(values):
    raw_multi = values.get("dms_message_multi_string")
    if _is_missing(raw_multi):
        message_multi = None
        message_text = None
    else:
        message_multi = str(raw_multi)
        message_text = decode_multi(message_multi)

    status_raw = values.get("dms_message_status")
    return {
        "message_multi": message_multi,
        "message_text": message_text,
        "message_status": decode_message_status(status_raw),
        "message_status_raw": _decode_int(status_raw),
        "message_source": _decode_str(values.get("dms_msg_table_source")),
    }
