import json
import math
from collections import defaultdict

PROPERTY_ALIASES = {
    "route": ("route", "Route", "ROUTE", "RouteS", "RTE", "Route_ID"),
    "direction": ("direction", "Direction", "DIRECTION", "Dir", "DIR"),
    "begin_postmile": ("begin_postmile", "BeginPostmile", "BEGIN_PM", "BPostmile", "BPM", "PMBegin"),
    "end_postmile": ("end_postmile", "EndPostmile", "END_PM", "EPostmile", "EPM", "PMEnd"),
}

MAX_SEGMENT_DISTANCE_KM = 10.0


def _prop(feature, key):
    props = feature.get("properties") or {}
    for alias in PROPERTY_ALIASES[key]:
        if alias in props and props[alias] not in (None, ""):
            return props[alias]
    return None


def _to_float(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _line_coordinates(geometry):
    gtype = geometry.get("type")
    if gtype == "LineString":
        return geometry.get("coordinates") or []
    if gtype == "MultiLineString":
        coords = []
        for part in geometry.get("coordinates") or []:
            coords.extend(part)
        return coords
    return []


def normalize_route(value):
    try:
        return str(int(value))
    except (TypeError, ValueError):
        return str(value).strip()


def index_shn_lines(path):
    with open(path) as fh:
        features = (json.load(fh) or {}).get("features", [])

    index = defaultdict(list)
    for feature in features:
        route = _prop(feature, "route")
        begin = _to_float(_prop(feature, "begin_postmile"))
        end = _to_float(_prop(feature, "end_postmile"))
        coords = _line_coordinates(feature.get("geometry") or {})
        if route is None or begin is None or end is None or not coords:
            continue
        lo, hi = (begin, end) if begin <= end else (end, begin)
        index[normalize_route(route)].append(
            {"lo": lo, "hi": hi, "direction": _prop(feature, "direction"), "coords": coords}
        )
    return index


def haversine_km(a, b):
    lon1, lat1 = a[0], a[1]
    lon2, lat2 = b[0], b[1]
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    x = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.asin(math.sqrt(x))


def _near_pair(coords, midpoint):
    return any(haversine_km(point, midpoint) <= MAX_SEGMENT_DISTANCE_KM for point in coords)


MAX_INTERNAL_GAP_KM = 15.0


def has_continuity_break(coords):
    return any(haversine_km(coords[i], coords[i + 1]) > MAX_INTERNAL_GAP_KM for i in range(len(coords) - 1))


def select_shn_segments(shn_by_route, route, direction, lo, hi, midpoint):
    selected = [
        seg
        for seg in shn_by_route.get(normalize_route(route), [])
        if (seg["direction"] is None or seg["direction"] == direction)
        and not (seg["hi"] < lo or seg["lo"] > hi)
        and _near_pair(seg["coords"], midpoint)
    ]
    selected.sort(key=lambda seg: seg["lo"])
    return selected


def direction_coverage(shn_by_route):
    segments = [seg for segs in shn_by_route.values() for seg in segs]
    return sum(1 for seg in segments if seg["direction"] is not None), len(segments)
