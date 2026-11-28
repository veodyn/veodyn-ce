import logging
import re

logger = logging.getLogger(__name__)

ROUTE_DIRECTION_RE = re.compile(r"^(\d+) ([A-Z])$")

ID_NAME_RE = re.compile(r"^(\d+) (.+)$")


def parse_webinit(text):
    stations = []
    for line in text.splitlines():
        parts = re.split(r" {2,}", line.strip())
        if not parts or parts[0].strip() != "VDS":
            continue

        route_dir_index = next((i for i, p in enumerate(parts) if ROUTE_DIRECTION_RE.match(p)), None)
        if route_dir_index is None or route_dir_index < 1 or len(parts) < route_dir_index + 6:
            logger.warning("caltrans_atms: skipping unparseable webinit row: %r", line)
            continue

        route, direction = ROUTE_DIRECTION_RE.match(parts[route_dir_index]).groups()

        name_parts = parts[1:route_dir_index]
        id_match = ID_NAME_RE.match(name_parts[0]) if name_parts else None
        if id_match:
            vds_id, first_word = id_match.groups()
            name = " ".join([first_word, *name_parts[1:]])
        elif name_parts and name_parts[0].isdigit() and len(name_parts) >= 2:
            vds_id, name = name_parts[0], " ".join(name_parts[1:])
        else:
            logger.warning("caltrans_atms: skipping unparseable webinit row (id/name): %r", line)
            continue

        try:
            postmile = float(parts[route_dir_index + 1])
            lon = float(parts[route_dir_index + 4])
            lat = float(parts[route_dir_index + 5])
        except ValueError:
            logger.warning("caltrans_atms: skipping unparseable webinit row (fields): %r", line)
            continue

        stations.append(
            {
                "vds_id": vds_id,
                "name": name,
                "route": route,
                "direction": direction,
                "postmile": postmile,
                "lon": lon,
                "lat": lat,
            }
        )
    return stations


def parse_webupdate(text):
    readings = []
    for line in text.splitlines():
        parts = re.findall(r'"[^"]*"|\S+', line.strip())
        if not parts or parts[0] != "VDS":
            continue
        if len(parts) < 6:
            logger.warning("caltrans_atms: skipping unparseable webupdate row: %r", line)
            continue
        readings.append(
            {
                "vds_id": parts[1],
                "color_code": parts[2],
                "speed": parts[3],
                "volume": parts[4],
                "good_lanes": parts[5],
            }
        )
    return readings
