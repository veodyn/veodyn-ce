def _is_missing(value):
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == ""
    return False


def require_configured(name, **fields):
    for field_name, value in fields.items():
        if _is_missing(value):
            return f"{name}: '{field_name}' is not configured"
    return None


def require_params(name, params, *field_names):
    for field_name in field_names:
        if _is_missing(params.get(field_name)):
            return f"{name}: '{field_name}' param is required"
    return None


def parse_object_query(query):
    from redash.query_runner.connector_base import parse_json_query

    config, error = parse_json_query(query)
    if error:
        return None, None, error
    if not isinstance(config, dict):
        return None, None, f"Invalid query JSON: must be a JSON object, not {type(config).__name__}"
    resource = config.get("resource")
    if resource is not None and not isinstance(resource, str):
        return None, None, f"Invalid query JSON: 'resource' must be a string, not {type(resource).__name__}"
    params = config.get("params")
    if params is None:
        params = {}
    if not isinstance(params, dict):
        return None, None, f"Invalid query JSON: 'params' must be a JSON object, not {type(params).__name__}"
    return config, params, None
