import json

DEFAULT_PORT = 161

MIN_PORT = 1
MAX_PORT = 65535


def _device_label(entry, index):
    if isinstance(entry, dict):
        name = entry.get("name")
        if isinstance(name, str) and name.strip():
            return f"'{name}'"
    return f"device at index {index}"


def validate_devices(raw_devices):
    try:
        parsed = json.loads(raw_devices)
    except (TypeError, json.JSONDecodeError) as e:
        return None, f"default_devices: invalid JSON ({e})"

    if not isinstance(parsed, list):
        return None, "default_devices: must be a JSON list of devices"

    if not parsed:
        return None, "default_devices: at least one device is required"

    devices = []
    for index, entry in enumerate(parsed):
        label = _device_label(entry, index)

        if not isinstance(entry, dict):
            return None, f"default_devices: {label} must be a JSON object"

        name = entry.get("name")
        if not isinstance(name, str) or not name.strip():
            return None, f"default_devices: {label} is missing a 'name'"

        host = entry.get("host")
        if not isinstance(host, str) or not host.strip():
            return None, f"default_devices: '{name}' is missing a 'host'"

        port = entry.get("port", DEFAULT_PORT)
        if isinstance(port, bool) or not isinstance(port, int):
            return None, f"default_devices: '{name}' has a non-integer port"
        if not (MIN_PORT <= port <= MAX_PORT):
            return None, f"default_devices: '{name}' has a port outside 1-65535"

        devices.append({"name": name, "host": host, "port": port})

    seen_names = set()
    for device in devices:
        if device["name"] in seen_names:
            return None, f"default_devices: '{device['name']}' is a duplicate device name"
        seen_names.add(device["name"])

    return devices, None


def validate_polling_limits(per_device_timeout, max_devices):
    if isinstance(max_devices, bool) or not isinstance(max_devices, int) or max_devices < 1:
        return f"max_devices: must be a positive integer, got {max_devices!r}"
    if isinstance(per_device_timeout, bool) or not isinstance(per_device_timeout, int) or per_device_timeout <= 0:
        return f"per_device_timeout: must be a positive integer, got {per_device_timeout!r}"
    return None
