from xml.etree.ElementTree import ParseError

from redash.query_runner.tmdd_request import ENVELOPE_NS, TMDD_NS
from redash.query_runner.tmdd_rows import ENUMERATIONS

__all__ = [
    "COORDINATE_BOUNDS",
    "MICRODEGREES",
    "TMDDResponseError",
    "branches",
    "coordinates",
    "enumerated",
    "first_text",
    "integer_value",
    "root_message",
    "text",
    "timestamp",
    "verbatim_text",
]

MICRODEGREES = 1000000.0

COORDINATE_BOUNDS = {"latitude": 90000000, "longitude": 180000000}


class TMDDResponseError(Exception):
    pass


def _parse(xml):
    from defusedxml.ElementTree import fromstring

    try:
        return fromstring(xml)
    except (ParseError, ValueError) as e:
        raise TMDDResponseError(f"TMDD: the response body is not well-formed XML: {e}") from e


def root_message(xml, message_name):
    root = _parse(xml)
    if root.tag == f"{{{ENVELOPE_NS}}}Envelope":
        body = root.find(f"{{{ENVELOPE_NS}}}Body")
        root = next(iter(body), None) if body is not None else None
        if root is None:
            raise TMDDResponseError("TMDD: the SOAP envelope carries no body element.")
    expected = f"{{{TMDD_NS}}}{message_name}"
    if root.tag != expected:
        raise TMDDResponseError(
            f"TMDD: expected a {message_name} response in the {TMDD_NS} namespace, the center sent {root.tag!r}."
        )
    qualified = next((e.tag for e in root.iter() if e is not root and e.tag.startswith(f"{{{TMDD_NS}}}")), None)
    if qualified is not None:
        raise TMDDResponseError(
            f"TMDD: {qualified!r} is namespace-qualified. The schema declares "
            'elementFormDefault="unqualified", so only the message root carries the TMDD '
            "namespace and every element inside it is bare. Decoding this document would "
            "match nothing and report an empty result instead of a malformed response."
        )
    return root


def text(element, path):
    if element is None:
        return None
    found = element.find(path)
    if found is None:
        return None
    return (found.text or "").strip() or None


def verbatim_text(element, path):
    if element is None:
        return None
    found = element.find(path)
    if found is None:
        return None
    return found.text or ""


def first_text(element, *paths):
    for path in paths:
        value = text(element, path)
        if value is not None:
            return value
    return None


def enumerated(type_name, value, path):
    if value is None:
        return None
    table = ENUMERATIONS[type_name]
    if value in table.values:
        return value
    low, high = table.integers
    try:
        number = int(value)
    except ValueError:
        number = None
    if number is not None and low <= number <= high:
        return value
    raise TMDDResponseError(
        f"TMDD: {path} carries {value!r}, which {type_name} does not define. "
        f"It accepts the integers {low} to {high} or one of: {', '.join(table.values)}."
    )


def integer_value(value, path):
    if value is None:
        return None
    try:
        return int(value)
    except ValueError as e:
        raise TMDDResponseError(f"TMDD: {path} carries {value!r}, which is not a whole number.") from e


def coordinates(geo, path):
    record = {"latitude": None, "longitude": None, "latitude_raw": None, "longitude_raw": None}
    if geo is None:
        return record
    for name in ("latitude", "longitude"):
        raw = integer_value(text(geo, name), f"{path}/{name}")
        limit = COORDINATE_BOUNDS[name]
        if raw is not None and not -limit <= raw <= limit:
            raise TMDDResponseError(
                f"TMDD: {path}/{name} carries {raw}, outside the mandatory {-limit} to {limit} "
                f"range the schema declares (matrix 7). The value is in millionths of a degree, "
                f"so the row this would produce claims a place that does not exist."
            )
        record[f"{name}_raw"] = raw
        record[name] = None if raw is None else raw / MICRODEGREES
    return record


def timestamp(parent, path):
    block = parent.find(path) if parent is not None else None
    if block is None:
        return None
    date = text(block, "date")
    moment = text(block, "time")
    if date is None or moment is None:
        raise TMDDResponseError(f"TMDD: {path} is missing its date or time; DateTimeZone needs both.")
    if len(date) != 8 or not date.isdigit() or not 6 <= len(moment) <= 10 or not moment.isdigit():
        raise TMDDResponseError(
            f"TMDD: {path} carries date {date!r} and time {moment!r}. The schema fixes date at 8 "
            "digits (YYYYMMDD) and time at 6 to 10 (HHMMSSssss)."
        )
    stamp = f"{date[0:4]}-{date[4:6]}-{date[6:8]}T{moment[0:2]}:{moment[2:4]}:{moment[4:6]}"
    if len(moment) > 6:
        stamp = f"{stamp}.{moment[6:]}"
    offset = text(block, "offset")
    if offset is None:
        return stamp
    if len(offset) != 5:
        raise TMDDResponseError(f"TMDD: {path}/offset carries {offset!r}; the schema fixes it at 5 characters.")
    return f"{stamp}{offset[0:3]}:{offset[3:5]}"


def _branch_value(element):
    children = list(element)
    if not children:
        return (element.text or "").strip() or None
    value = {}
    for child in children:
        rendered = _branch_value(child)
        if child.tag not in value:
            value[child.tag] = rendered
        elif isinstance(value[child.tag], list):
            value[child.tag].append(rendered)
        else:
            value[child.tag] = [value[child.tag], rendered]
    return value


def branches(parent, path):
    items = []
    for element in parent.findall(path):
        branch = next(iter(element), None)
        if branch is not None:
            items.append({"kind": branch.tag, "value": _branch_value(branch)})
    return items
