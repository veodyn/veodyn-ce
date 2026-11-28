import json

from redash.query_runner.tmdd_request import DEVICE_TYPE_DMS
from redash.query_runner.tmdd_rows import RESOURCE_COLUMNS
from redash.query_runner.tmdd_xml import (
    TMDDResponseError,
    branches,
    coordinates,
    enumerated,
    first_text,
    root_message,
    text,
    timestamp,
    verbatim_text,
)

__all__ = ["TMDDResponseError", "decode"]

RESOURCE_MESSAGES = {
    "events": ("fEUMsg", "FEU"),
    "dms_inventory": ("dMSInventoryMsg", "dms-inventory-item"),
    "dms_status": ("dMSStatusMsg", "dms-status-item"),
}


def _decode_dms_inventory(item):
    header = item.find("device-inventory-header")
    if header is None:
        raise TMDDResponseError("TMDD: a dms-inventory-item carries no device-inventory-header.")
    record = {
        "device_id": text(header, "device-id"),
        "device_name": text(header, "device-name"),
        "device_type": DEVICE_TYPE_DMS,
        "roadway": first_text(header, "route-designator", "link-name"),
        "direction": enumerated(
            "Link-direction", text(header, "link-direction"), "device-inventory-header/link-direction"
        ),
    }
    record.update(coordinates(header.find("device-location"), "device-inventory-header/device-location"))
    return record


def _decode_dms_status(item):
    header = item.find("device-status-header")
    if header is None:
        raise TMDDResponseError("TMDD: a dms-status-item carries no device-status-header.")
    beacon = text(item, "message-beacon")
    if beacon is not None and beacon not in ("0", "1"):
        raise TMDDResponseError(
            f"TMDD: message-beacon carries {beacon!r}. DmsMessageBeacon is an unsignedByte "
            "restricted to 0 or 1, not an xs:boolean."
        )
    return {
        "device_id": text(header, "device-id"),
        "oper_status": enumerated(
            "Device-operational-status", text(header, "device-status"), "device-status-header/device-status"
        ),
        "current_message": verbatim_text(item, "current-message"),
        "beacon_on": None if beacon is None else beacon == "1",
        "last_update": timestamp(header, "last-comm-time"),
    }


def _event_headline(feu):
    headline = feu.find("event-headline/headline")
    branch = next(iter(headline), None) if headline is not None else None
    if branch is None:
        return None, None
    return branch.tag, (branch.text or "").strip() or None


def _event_indicator(feu, field, type_name):
    for indicator in feu.findall("event-indicators/event-indicator"):
        value = text(indicator, field)
        if value is not None:
            return enumerated(type_name, value, f"event-indicator/{field}")
    return None


def _event_roadway(details):
    for detail in details:
        for location in detail.findall("event-locations/event-location"):
            value = first_text(
                location,
                "location-on-link/link-designator",
                "location-on-link/link-name",
                "location-on-link/primary-location/link-name",
            )
            if value is not None:
                return value
    return None


def _event_place(details):
    place = {"direction": None, **coordinates(None, "")}
    if not details:
        return place
    for location in details[0].findall("event-locations/event-location"):
        if place["direction"] is None:
            place["direction"] = enumerated(
                "Link-direction",
                text(location, "location-on-link/link-direction"),
                "event-location/location-on-link/link-direction",
            )
        if place["latitude_raw"] is not None:
            continue
        for path in ("geo-location", "location-on-link/primary-location/geo-location", "landmark/geo-location"):
            geo = location.find(path)
            if geo is not None:
                place.update(coordinates(geo, f"event-location/{path}"))
                break
    return place


def _decode_event(feu):
    details = feu.findall("event-element-details/event-element-detail")
    descriptions, locations, update_times = [], [], []
    for detail in details:
        enumerated("Event-category", text(detail, "event-category"), "event-element-detail/event-category")
        descriptions.extend(branches(detail, "event-descriptions/event-description"))
        locations.extend(branches(detail, "event-locations/event-location"))
        update_times.append(timestamp(detail, "event-times/update-time"))
    event_type, event_type_code = _event_headline(feu)
    record = {
        "event_id": text(feu, "event-reference/event-id"),
        "event_type": event_type,
        "event_type_code": event_type_code,
        "severity": _event_indicator(feu, "severity", "Event-severity"),
        "status": _event_indicator(feu, "status", "Event-incident-status"),
        "description": text(feu, "event-comments/event-comment"),
        "descriptions": json.dumps(descriptions),
        "locations": json.dumps(locations),
        "update_times": json.dumps(update_times),
        "roadway": _event_roadway(details),
        "start_time": next((t for t in (timestamp(d, "event-times/start-time") for d in details) if t), None),
        "update_time": timestamp(feu, "event-reference/update-time"),
    }
    record.update(_event_place(details))
    return record


_DECODERS = {
    "events": _decode_event,
    "dms_inventory": _decode_dms_inventory,
    "dms_status": _decode_dms_status,
}


def decode(resource, xml):
    if resource not in RESOURCE_MESSAGES:
        known = ", ".join(sorted(RESOURCE_MESSAGES))
        raise ValueError(f"TMDD: no response is defined for resource {resource!r}. Known resources: {known}.")
    message_name, item_name = RESOURCE_MESSAGES[resource]
    root = root_message(xml, message_name)
    template = dict.fromkeys(RESOURCE_COLUMNS[resource])
    return [{**template, **_DECODERS[resource](item)} for item in root.findall(item_name)]
