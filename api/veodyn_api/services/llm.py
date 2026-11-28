import ast
import json
import logging
import time
from functools import lru_cache
from typing import Any

import httpx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.settings import Settings, get_settings

logger = logging.getLogger(__name__)

ANTHROPIC_VERSION = "2023-06-01"
MAX_LOGGED_BODY = 600

RETRY_STATUS = frozenset({408, 409, 429, 500, 502, 503, 504, 529})
MAX_ATTEMPTS = 3
BACKOFF_SECONDS = 1.5


def _unavailable(detail: str) -> ApiError:
    return ApiError(ErrorId.AI_PROVIDER_FAILED, detail, status_code=502)


def _redacted(body: str, api_key: str) -> str:
    safe = body.replace(api_key, "<redacted>") if api_key else body
    return safe[:MAX_LOGGED_BODY]


class LlmClient:
    def __init__(self, settings: Settings) -> None:
        self._api_key = settings.ai_api_key
        self._model = settings.ai_model
        self._max_tokens = settings.ai_max_output_tokens
        self._temperature = settings.ai_temperature
        self._url = f"{settings.ai_base_url.rstrip('/')}/v1/messages"
        self._client = httpx.Client(timeout=settings.ai_timeout_seconds)

    @property
    def configured(self) -> bool:
        return bool(self._api_key)

    def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        headers = {
            "x-api-key": self._api_key,
            "anthropic-version": ANTHROPIC_VERSION,
            "content-type": "application/json",
        }
        last: str = "the model provider did not answer"
        for attempt in range(MAX_ATTEMPTS):
            try:
                response = self._client.post(self._url, headers=headers, json=payload)
            except httpx.HTTPError as exc:
                last = f"the model provider is unreachable: {exc}"
            else:
                if response.status_code < 400:
                    body = response.json()
                    return body if isinstance(body, dict) else {}
                last = f"the model provider returned {response.status_code}"
                logger.warning("%s: %s", last, _redacted(response.text, self._api_key))
                if response.status_code not in RETRY_STATUS:
                    break
            if attempt < MAX_ATTEMPTS - 1:
                time.sleep(BACKOFF_SECONDS * (attempt + 1))
        raise _unavailable(last)

    def _tool_call(
        self,
        *,
        system: str,
        messages: list[dict[str, str]],
        schema: dict[str, Any],
        tool_name: str,
    ) -> dict[str, Any]:
        if not self.configured:
            raise ApiError(ErrorId.AI_NOT_CONFIGURED, "no model credential is configured", status_code=503)

        request: dict[str, Any] = {
            "model": self._model,
            "max_tokens": self._max_tokens,
            "system": system,
            "messages": messages,
            "tools": [{"name": tool_name, "description": "Return the result.", "input_schema": schema}],
            "tool_choice": {"type": "tool", "name": tool_name},
        }
        if self._temperature is not None:
            request["temperature"] = self._temperature

        body = self._post(request)

        if body.get("stop_reason") == "max_tokens":
            raise _unavailable("the model's answer was truncated")

        for block in body.get("content") or []:
            if isinstance(block, dict) and block.get("type") == "tool_use":
                result = block.get("input")
                if isinstance(result, dict):
                    if not result:
                        logger.warning(
                            "the model answered the forced %s call with an empty input (stop_reason=%s)",
                            tool_name,
                            body.get("stop_reason"),
                        )
                    return result
        raise _unavailable("the model returned no structured result")

    def structured(
        self,
        *,
        system: str,
        prompt: str,
        schema: dict[str, Any],
        tool_name: str,
    ) -> dict[str, Any]:
        return self._tool_call(
            system=system,
            messages=[{"role": "user", "content": prompt}],
            schema=schema,
            tool_name=tool_name,
        )

    def conversation(
        self,
        *,
        system: str,
        messages: list[dict[str, str]],
        schema: dict[str, Any],
        tool_name: str,
    ) -> dict[str, Any]:
        return self._tool_call(
            system=system,
            messages=[{"role": message["role"], "content": message["content"]} for message in messages],
            schema=schema,
            tool_name=tool_name,
        )

    def close(self) -> None:
        self._client.close()


@lru_cache
def get_llm_client() -> LlmClient:
    return LlmClient(get_settings())


def _parse_embedded(text: str) -> Any | None:
    for decode in (json.loads, ast.literal_eval):
        try:
            return decode(text)
        except (ValueError, SyntaxError, MemoryError, RecursionError):
            continue
    return None


def as_objects(value: Any) -> list[dict[str, Any]]:
    if isinstance(value, str):
        parsed = _parse_embedded(value)
        if parsed is None:
            logger.warning("a tool field that should hold objects was unparseable: %s", value[:200])
            return []
        value = parsed
    if isinstance(value, dict):
        value = [value]
    if not isinstance(value, list):
        logger.warning("a tool field that should hold objects arrived as %s", type(value).__name__)
        return []

    objects: list[dict[str, Any]] = []
    for item in value:
        if isinstance(item, str):
            try:
                item = json.loads(item)
            except ValueError:
                logger.warning("dropped a tool list entry that was neither an object nor JSON text")
                continue
        if isinstance(item, dict):
            objects.append(item)
        else:
            logger.warning("dropped a tool list entry of type %s", type(item).__name__)
    return objects


def compact_json(value: Any) -> str:
    return json.dumps(value, separators=(",", ":"), default=str)
