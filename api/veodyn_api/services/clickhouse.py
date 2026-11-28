from typing import Any

import httpx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.settings import Settings

UNKNOWN_TABLE = 60
UNKNOWN_DATABASE = 81
UNKNOWN_IDENTIFIER = 47


class WarehouseTableMissing(ApiError):
    pass


class WarehouseDatabaseMissing(ApiError):
    pass


class WarehouseColumnMissing(ApiError):
    pass


def _failure(response: httpx.Response) -> tuple[int | None, str]:
    body = response.text.strip()
    try:
        payload = response.json()
    except ValueError:
        payload = None
    exception = payload.get("exception") if isinstance(payload, dict) else None
    if isinstance(exception, str) and exception:
        code = None
        head, _, _ = exception.partition(".")
        digits = head.removeprefix("Code:").strip()
        if digits.isdigit():
            code = int(digits)
        return code, exception
    first_line = body.splitlines()[:1]
    return None, first_line[0] if first_line else str(response.status_code)


class ClickHouseClient:
    def __init__(self, settings: Settings) -> None:
        self._url = settings.clickhouse_url.rstrip("/")
        self._auth = (settings.clickhouse_user, settings.clickhouse_password)
        self._timeout = settings.clickhouse_timeout_seconds
        self._database = settings.clickhouse_database

    @property
    def configured(self) -> bool:
        return bool(self._url)

    def query(self, sql: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        if not self.configured:
            raise ApiError(
                ErrorId.WAREHOUSE_NOT_CONFIGURED,
                "no historical warehouse is configured for this instance",
                status_code=503,
            )

        query_params: dict[str, Any] = {f"param_{key}": value for key, value in (params or {}).items()}
        if self._database:
            query_params["database"] = self._database
        try:
            response = httpx.post(
                self._url,
                content=f"{sql}\nFORMAT JSON",
                params=query_params,
                auth=self._auth,
                timeout=self._timeout,
            )
        except httpx.HTTPError as exc:
            raise ApiError(
                ErrorId.WAREHOUSE_UNREACHABLE,
                "the historical warehouse is not answering",
                status_code=502,
            ) from exc

        if response.status_code >= 400:
            code, reason = _failure(response)
            cause: type[ApiError] = ApiError
            if code == UNKNOWN_TABLE:
                cause = WarehouseTableMissing
            elif code == UNKNOWN_DATABASE:
                cause = WarehouseDatabaseMissing
            elif code == UNKNOWN_IDENTIFIER:
                cause = WarehouseColumnMissing
            raise cause(
                ErrorId.WAREHOUSE_UNREACHABLE,
                f"the historical warehouse refused a read: {reason}",
                status_code=502,
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise ApiError(
                ErrorId.WAREHOUSE_UNREACHABLE,
                "the historical warehouse returned a non-JSON body",
                status_code=502,
            ) from exc

        data = payload.get("data") if isinstance(payload, dict) else None
        return data if isinstance(data, list) else []


def get_clickhouse_client(settings: Settings) -> ClickHouseClient:
    return ClickHouseClient(settings)
