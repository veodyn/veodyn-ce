from abc import ABC, abstractmethod
from typing import Any

import httpx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash_payload import auth_headers, json_object


def _refuse(response: httpx.Response, refusal: str) -> None:
    if response.status_code >= 500:
        raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
    if response.status_code >= 400 or response.is_redirect:
        raise ApiError(ErrorId.FEED_ALERT_SYNC_FAILED, f"{refusal} ({response.status_code})", status_code=502)


class QueryWriteVerbs(ABC):
    @abstractmethod
    def _post(self, path: str, headers: dict[str, str], json: dict[str, Any]) -> httpx.Response: ...

    @abstractmethod
    def _delete(self, path: str, headers: dict[str, str]) -> httpx.Response: ...

    def create_query(
        self,
        *,
        name: str,
        query: str,
        data_source_id: int,
        schedule_interval: int | None = None,
        description: str = "",
        api_key: str | None = None,
        cookie: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "name": name,
            "query": query,
            "data_source_id": data_source_id,
            "description": description,
            "is_draft": False,
            "options": {},
        }
        if schedule_interval is not None:
            payload["schedule"] = {"interval": schedule_interval, "until": None, "day_of_week": None, "time": None}
        response = self._post("/api/queries", auth_headers(api_key, cookie), payload)
        _refuse(response, "redash refused to create the query")
        created = json_object(response, "the new query")
        query_id = created.get("id")
        if not isinstance(query_id, int) or isinstance(query_id, bool):
            raise ApiError(
                ErrorId.FEED_ALERT_SYNC_FAILED,
                "redash answered the create with no usable query id",
                status_code=502,
            )
        return created

    def archive_query(self, query_id: int, *, api_key: str | None = None, cookie: str | None = None) -> bool:
        response = self._delete(f"/api/queries/{query_id}", auth_headers(api_key, cookie))
        if response.status_code == 404:
            return False
        _refuse(response, f"redash refused to archive query {query_id}")
        return True
