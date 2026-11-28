from abc import ABC, abstractmethod
from typing import Any

import httpx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash_payload import auth_headers, json_object


def _refuse(response: httpx.Response, refusal: str) -> None:
    if response.status_code >= 500:
        raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
    if response.status_code >= 400 or response.is_redirect:
        raise ApiError(ErrorId.KPI_ALERT_SYNC_FAILED, f"{refusal} ({response.status_code})", status_code=502)


class AlertVerbs(ABC):
    @abstractmethod
    def _get(self, path: str, headers: dict[str, str], params: dict[str, Any] | None = None) -> httpx.Response: ...

    @abstractmethod
    def _post(self, path: str, headers: dict[str, str], json: dict[str, Any]) -> httpx.Response: ...

    @abstractmethod
    def _delete(self, path: str, headers: dict[str, str]) -> httpx.Response: ...

    def get_alert(
        self, alert_id: int, *, api_key: str | None = None, cookie: str | None = None
    ) -> dict[str, Any] | None:
        response = self._get(f"/api/alerts/{alert_id}", auth_headers(api_key, cookie))
        if response.status_code == 404:
            return None
        _refuse(response, f"alert {alert_id} is not readable")
        return json_object(response, f"alert {alert_id}")

    def create_alert(
        self,
        *,
        name: str,
        query_id: int,
        options: dict[str, Any],
        rearm: int | None = None,
        api_key: str | None = None,
        cookie: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {"name": name, "query_id": query_id, "options": options, "rearm": rearm}
        response = self._post("/api/alerts", auth_headers(api_key, cookie), payload)
        _refuse(response, "redash refused to create the alert")
        created = json_object(response, "the new alert")
        alert_id = created.get("id")
        if not isinstance(alert_id, int) or isinstance(alert_id, bool):
            raise ApiError(
                ErrorId.KPI_ALERT_SYNC_FAILED,
                "redash answered the create with no usable alert id",
                status_code=502,
            )
        return created

    def update_alert(
        self,
        alert_id: int,
        *,
        payload: dict[str, Any],
        api_key: str | None = None,
        cookie: str | None = None,
    ) -> dict[str, Any] | None:
        response = self._post(f"/api/alerts/{alert_id}", auth_headers(api_key, cookie), payload)
        if response.status_code == 404:
            return None
        _refuse(response, f"redash refused to update alert {alert_id}")
        return json_object(response, f"alert {alert_id}")

    def delete_alert(self, alert_id: int, *, api_key: str | None = None, cookie: str | None = None) -> bool:
        response = self._delete(f"/api/alerts/{alert_id}", auth_headers(api_key, cookie))
        if response.status_code == 404:
            return False
        _refuse(response, f"redash refused to delete alert {alert_id}")
        return True
