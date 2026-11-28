HISTORICAL_CAPTURE_FIELDS = {
    "enable_historical_capture": {
        "type": "boolean",
        "title": "Historical capture (scheduled runs → warehouse)",
        "default": False,
    },
    "capture_manual_runs": {
        "type": "boolean",
        "title": "Capture manual runs too",
        "default": False,
    },
    "historical_retention_days": {
        "type": "number",
        "title": "Historical retention (days, 0 = keep forever)",
        "default": 0,
    },
}


def add_historical_capture_fields(schema):
    augmented = dict(schema)
    properties = dict(augmented.get("properties", {}))
    for name, field in HISTORICAL_CAPTURE_FIELDS.items():
        if name not in properties:
            properties[name] = dict(field)
    augmented["properties"] = properties
    augmented.setdefault("type", "object")
    return augmented
