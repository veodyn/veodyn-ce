import time
from typing import Any

import httpx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash_alerts import AlertVerbs
from veodyn_api.services.redash_payload import auth_headers, dig, json_object
from veodyn_api.services.redash_query_writes import QueryWriteVerbs

JOB_FINISHED = 3
JOB_FAILED = 4
JOB_CANCELLED = 5
POLL_INTERVAL_SECONDS = 0.5


class RedashClient(AlertVerbs, QueryWriteVerbs):
    def __init__(self, base_url: str, timeout: float = 10.0) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.Client(timeout=timeout, follow_redirects=False)

    def _get(self, path: str, headers: dict[str, str], params: dict[str, Any] | None = None) -> httpx.Response:
        try:
            return self._client.get(f"{self._base_url}{path}", headers=headers, params=params)
        except httpx.HTTPError as exc:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash unreachable: {exc}", status_code=503) from exc

    def _post(self, path: str, headers: dict[str, str], json: dict[str, Any]) -> httpx.Response:
        try:
            return self._client.post(f"{self._base_url}{path}", headers=headers, json=json)
        except httpx.HTTPError as exc:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash unreachable: {exc}", status_code=503) from exc

    def _delete(self, path: str, headers: dict[str, str]) -> httpx.Response:
        try:
            return self._client.delete(f"{self._base_url}{path}", headers=headers)
        except httpx.HTTPError as exc:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash unreachable: {exc}", status_code=503) from exc

    def get_session(self, cookie: str | None, authorization: str | None) -> dict[str, Any]:
        headers = {"accept": "application/json"}
        if cookie:
            headers["cookie"] = cookie
        if authorization:
            headers["authorization"] = authorization

        response = self._get("/api/session", headers)
        if response.is_redirect or response.status_code in (401, 403, 404):
            raise ApiError(ErrorId.UNAUTHENTICATED, "redash rejected the credential", status_code=401)
        if response.status_code >= 500:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
        return json_object(response, "the session")

    def get_query(self, query_id: int, *, api_key: str | None = None, cookie: str | None = None) -> dict[str, Any]:
        response = self._get(f"/api/queries/{query_id}", auth_headers(api_key, cookie))
        if response.status_code >= 500:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
        if response.status_code >= 400 or response.is_redirect:
            raise ApiError(
                ErrorId.KPI_SOURCE_UNRESOLVABLE,
                f"query {query_id} does not exist or is not accessible",
                status_code=422,
            )
        return json_object(response, f"query {query_id}")

    def execute_query(
        self, query_id: int, max_age: int, *, api_key: str | None = None, cookie: str | None = None
    ) -> dict[str, Any]:
        response = self._post(f"/api/queries/{query_id}/results", auth_headers(api_key, cookie), {"max_age": max_age})
        if response.status_code in (403, 404) or response.is_redirect:
            raise ApiError(
                ErrorId.KPI_SOURCE_UNRESOLVABLE,
                f"query {query_id} does not exist or is not accessible",
                status_code=422,
            )
        if response.status_code >= 400:
            raise ApiError(ErrorId.QUERY_EXECUTION_FAILED, f"redash refused to run query {query_id}", status_code=502)
        return json_object(response, f"running query {query_id}")

    def poll_job(
        self, job_id: str, *, api_key: str | None = None, cookie: str | None = None, timeout_seconds: int
    ) -> dict[str, Any]:
        deadline = time.monotonic() + timeout_seconds
        while True:
            response = self._get(f"/api/jobs/{job_id}", auth_headers(api_key, cookie))
            if response.status_code >= 400 or response.is_redirect:
                raise ApiError(
                    ErrorId.QUERY_EXECUTION_FAILED,
                    f"redash stopped reporting on job {job_id}",
                    status_code=502,
                )
            job = json_object(response, f"job {job_id}").get("job") or {}
            status = job.get("status")
            if status == JOB_FINISHED:
                return job
            if status in (JOB_FAILED, JOB_CANCELLED):
                raise ApiError(
                    ErrorId.QUERY_EXECUTION_FAILED,
                    str(job.get("error") or "the source query failed"),
                    status_code=502,
                )
            if time.monotonic() >= deadline:
                raise ApiError(
                    ErrorId.KPI_EVALUATION_TIMED_OUT,
                    f"the source query was still running after {timeout_seconds}s",
                    status_code=504,
                )
            time.sleep(POLL_INTERVAL_SECONDS)

    def get_query_result(
        self, result_id: int, *, api_key: str | None = None, cookie: str | None = None
    ) -> dict[str, Any]:
        response = self._get(f"/api/query_results/{result_id}", auth_headers(api_key, cookie))
        if response.status_code >= 400:
            raise ApiError(ErrorId.QUERY_EXECUTION_FAILED, f"result {result_id} is not readable", status_code=502)
        return json_object(response, f"result {result_id}")

    def fetch_result_data(
        self,
        query_id: int,
        max_age: int,
        *,
        api_key: str | None = None,
        cookie: str | None = None,
        timeout_seconds: int,
    ) -> dict[str, Any]:
        what = f"query {query_id}"
        deadline = time.monotonic() + timeout_seconds
        payload = self.execute_query(query_id, max_age, api_key=api_key, cookie=cookie)
        if "query_result" in payload:
            data: dict[str, Any] = dig(payload, ("query_result", "data"), what)
            return data

        job_id = str(dig(payload, ("job", "id"), what))
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ApiError(
                ErrorId.KPI_EVALUATION_TIMED_OUT,
                f"submitting {what} used the whole {timeout_seconds}s budget",
                status_code=504,
            )
        job = self.poll_job(job_id, api_key=api_key, cookie=cookie, timeout_seconds=int(remaining))
        result_id = int(dig(job, ("query_result_id",), f"the finished job for {what}"))
        result = self.get_query_result(result_id, api_key=api_key, cookie=cookie)
        finished: dict[str, Any] = dig(result, ("query_result", "data"), what)
        return finished

    def get_dashboard(
        self, dashboard_id: int, *, api_key: str | None = None, cookie: str | None = None
    ) -> dict[str, Any]:
        response = self._get(f"/api/dashboards/{dashboard_id}", auth_headers(api_key, cookie))
        if response.status_code >= 500:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
        if response.status_code >= 400 or response.is_redirect:
            raise ApiError(
                ErrorId.KPI_SOURCE_UNRESOLVABLE,
                f"dashboard {dashboard_id} does not exist or is not accessible",
                status_code=422,
            )
        return json_object(response, f"dashboard {dashboard_id}")

    def list_tagged(
        self,
        collection: str,
        tag: str,
        *,
        api_key: str | None = None,
        cookie: str | None = None,
        page_size: int = 250,
    ) -> list[dict[str, Any]]:
        params: dict[str, Any] = {"page_size": page_size}
        if tag:
            params["tags"] = tag
        response = self._get(f"/api/{collection}", auth_headers(api_key, cookie), params)
        if response.status_code >= 500:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
        if response.status_code >= 400 or response.is_redirect:
            raise ApiError(ErrorId.UNAUTHENTICATED, "redash rejected the credential", status_code=401)
        results = json_object(response, f"tagged {collection}").get("results")
        return [row for row in results if isinstance(row, dict)] if isinstance(results, list) else []

    def list_data_sources(self, *, api_key: str | None = None, cookie: str | None = None) -> list[dict[str, Any]]:
        response = self._get("/api/data_sources", auth_headers(api_key, cookie))
        if response.status_code >= 500:
            raise ApiError(ErrorId.REDASH_UNREACHABLE, f"redash returned {response.status_code}", status_code=503)
        if response.status_code >= 400 or response.is_redirect:
            raise ApiError(ErrorId.UNAUTHENTICATED, "redash rejected the credential", status_code=401)
        try:
            payload = response.json()
        except ValueError as exc:
            raise ApiError(
                ErrorId.REDASH_UNREACHABLE,
                "redash returned a non-JSON body for the data sources",
                status_code=502,
            ) from exc
        return [row for row in payload if isinstance(row, dict)] if isinstance(payload, list) else []

    def close(self) -> None:
        self._client.close()
