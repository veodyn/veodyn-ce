from typing import Any

import httpx

from veodyn_api.errors import ApiError, ErrorId


def json_object(response: httpx.Response, what: str) -> dict[str, Any]:
    try:
        payload = response.json()
    except ValueError as exc:
        raise ApiError(
            ErrorId.REDASH_UNREACHABLE,
            f"redash returned a non-JSON body for {what}",
            status_code=502,
        ) from exc
    if not isinstance(payload, dict):
        raise ApiError(
            ErrorId.REDASH_UNREACHABLE,
            f"redash returned an unexpected body for {what}",
            status_code=502,
        )
    return payload


def dig(payload: dict[str, Any], path: tuple[str, ...], what: str) -> Any:
    cursor: Any = payload
    for key in path:
        if not isinstance(cursor, dict) or key not in cursor:
            raise ApiError(
                ErrorId.QUERY_EXECUTION_FAILED,
                f"redash response for {what} has no {'.'.join(path)}",
                status_code=502,
            )
        cursor = cursor[key]
    return cursor


REDASH_CSRF_COOKIE = "csrf_token"


def cookie_value(cookie: str, name: str) -> str | None:
    for part in cookie.split(";"):
        key, sep, value = part.strip().partition("=")
        if sep and key == name:
            return value.strip().strip('"')
    return None


def auth_headers(api_key: str | None, cookie: str | None) -> dict[str, str]:
    headers = {"accept": "application/json"}
    if api_key:
        headers["authorization"] = f"Key {api_key}"
    if cookie:
        headers["cookie"] = cookie
        csrf_token = cookie_value(cookie, REDASH_CSRF_COOKIE)
        if csrf_token:
            headers["x-csrf-token"] = csrf_token
    return headers
