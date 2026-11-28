import datetime
from xml.etree import ElementTree as ET

from redash.query_runner.tmdd_config import (
    DEFAULT_MESSAGE_TYPE_ID,
    DEFAULT_MESSAGE_TYPE_VERSION,
    DEFAULT_SOAP_ACTION,
)

__all__ = ["ENVELOPE_NS", "TMDD_NS", "build_request", "soap_action_header"]

ENVELOPE_NS = "http://schemas.xmlsoap.org/soap/envelope/"
TMDD_NS = "http://www.tmdd.org/303/messages"

ET.register_namespace("soap", ENVELOPE_NS)
ET.register_namespace("tmdd", TMDD_NS)

DEVICE_TYPE_DMS = "dynamic message sign"
EVENT_REQUEST_FOCUS = "all current events"

DEVICE_INFORMATION_TYPES = {
    "dms_inventory": "device inventory",
    "dms_status": "device status",
}


def soap_action_header(config):
    return '"{}"'.format(config.get("soap_action") or DEFAULT_SOAP_ACTION)


def _root(body_element_name):
    envelope = ET.Element(f"{{{ENVELOPE_NS}}}Envelope")
    body = ET.SubElement(envelope, f"{{{ENVELOPE_NS}}}Body")
    message = ET.SubElement(body, f"{{{TMDD_NS}}}{body_element_name}")
    return envelope, message


def _text(parent, name, value):
    child = ET.SubElement(parent, name)
    child.text = value
    return child


def unsigned_byte(key, raw, default):
    if raw is None or raw == "":
        return str(default)
    try:
        number = float(raw)
    except (TypeError, ValueError):
        number = None
    if number is None or number != int(number) or not 0 <= number <= 255:
        raise ValueError(
            f"TMDD: {key} must be a whole number from 0 to 255, the schema types it xs:unsignedByte. Got {raw!r}."
        )
    return str(int(number))


def _authentication(message, config):
    username = (config.get("username") or "").strip()
    password = config.get("password") or ""
    if not username:
        return
    block = ET.SubElement(message, "authentication")
    _text(block, "user-id", username)
    _text(block, "password", password)


def _organization_information(parent, config):
    block = ET.SubElement(parent, "organization-information")
    _text(block, "organization-id", config.get("organization_id") or "")
    return block


def _date_time_zone(parent, name, moment):
    block = ET.SubElement(parent, name)
    _text(block, "date", moment.strftime("%Y%m%d"))
    _text(block, "time", moment.strftime("%H%M%S"))
    utc_offset = moment.utcoffset()
    if utc_offset is not None:
        minutes = int(utc_offset.total_seconds()) // 60
        sign = "-" if minutes < 0 else "+"
        hours, remainder = divmod(abs(minutes), 60)
        _text(block, "offset", f"{sign}{hours:02d}{remainder:02d}")
    return block


def _build_events(config, now):
    envelope, message = _root("eventRequestMsg")
    _authentication(message, config)
    header = ET.SubElement(message, "request-header")
    _organization_information(header, config)
    _text(
        header,
        "message-type-id",
        unsigned_byte("message_type_id", config.get("message_type_id"), DEFAULT_MESSAGE_TYPE_ID),
    )
    _text(
        header,
        "message-type-version",
        unsigned_byte("message_type_version", config.get("message_type_version"), DEFAULT_MESSAGE_TYPE_VERSION),
    )
    _date_time_zone(header, "message-time-stamp", now)
    _text(ET.SubElement(message, "request-type"), "request-focus", EVENT_REQUEST_FOCUS)
    return envelope


def _build_device_information(config, information_type):
    envelope, message = _root("deviceInformationRequestMsg")
    _authentication(message, config)
    _organization_information(message, config)
    _text(message, "device-type", DEVICE_TYPE_DMS)
    _text(message, "device-information-type", information_type)
    return envelope


def build_request(resource, config, params, now=None):
    del params
    moment = now if now is not None else datetime.datetime.now(datetime.timezone.utc)
    if resource == "events":
        envelope = _build_events(config, moment)
    elif resource in DEVICE_INFORMATION_TYPES:
        envelope = _build_device_information(config, DEVICE_INFORMATION_TYPES[resource])
    else:
        known = ", ".join(["events", *sorted(DEVICE_INFORMATION_TYPES)])
        raise ValueError(f"TMDD: no request is defined for resource {resource!r}. Known resources: {known}.")
    return ET.tostring(envelope, encoding="utf-8")
