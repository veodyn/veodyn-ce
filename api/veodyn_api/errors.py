import logging
from enum import StrEnum
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


class ErrorId(StrEnum):
    UNAUTHENTICATED = "VEODYN_UNAUTHENTICATED"
    FORBIDDEN = "VEODYN_FORBIDDEN"
    INVALID_REQUEST = "VEODYN_INVALID_REQUEST"
    INTERNAL_ERROR = "VEODYN_INTERNAL_ERROR"
    KPI_NOT_FOUND = "VEODYN_KPI_NOT_FOUND"
    KPI_SLUG_TAKEN = "VEODYN_KPI_SLUG_TAKEN"
    KPI_SOURCE_UNRESOLVABLE = "VEODYN_KPI_SOURCE_UNRESOLVABLE"
    KPI_SOURCE_NOT_SUPPORTED = "VEODYN_KPI_SOURCE_NOT_SUPPORTED"
    KPI_SOURCE_NOT_SCALAR = "VEODYN_KPI_SOURCE_NOT_SCALAR"
    KPI_THRESHOLDS_INCONSISTENT = "VEODYN_KPI_THRESHOLDS_INCONSISTENT"
    KPI_VALUE_COLUMN_MISSING = "VEODYN_KPI_VALUE_COLUMN_MISSING"
    KPI_VALUE_NOT_NUMERIC = "VEODYN_KPI_VALUE_NOT_NUMERIC"
    KPI_RESULT_EMPTY = "VEODYN_KPI_RESULT_EMPTY"
    KPI_EVALUATION_TIMED_OUT = "VEODYN_KPI_EVALUATION_TIMED_OUT"
    KPI_ALERT_SYNC_FAILED = "VEODYN_KPI_ALERT_SYNC_FAILED"
    REPORT_NOT_FOUND = "VEODYN_REPORT_NOT_FOUND"
    REPORT_ID_TAKEN = "VEODYN_REPORT_ID_TAKEN"
    REPORT_EDIT_LOCKED = "VEODYN_REPORT_EDIT_LOCKED"
    REPORT_REVISION_STALE = "VEODYN_REPORT_REVISION_STALE"
    REPORT_TRANSITION_REFUSED = "VEODYN_REPORT_TRANSITION_REFUSED"
    REPORT_SNAPSHOT_INCOMPLETE = "VEODYN_REPORT_SNAPSHOT_INCOMPLETE"
    DATASET_NOT_FOUND = "VEODYN_DATASET_NOT_FOUND"
    UNKNOWN_OBJECT_TYPE = "VEODYN_UNKNOWN_OBJECT_TYPE"
    CAPTURE_INTERVAL_INVALID = "VEODYN_CAPTURE_INTERVAL_INVALID"
    FEED_ALERT_SYNC_FAILED = "VEODYN_FEED_ALERT_SYNC_FAILED"
    CAPTURE_NOT_WATCHABLE = "VEODYN_CAPTURE_NOT_WATCHABLE"
    TAG_PREFIX_RESERVED = "VEODYN_TAG_PREFIX_RESERVED"
    TAG_TOO_LONG = "VEODYN_TAG_TOO_LONG"
    TOO_MANY_TAGS = "VEODYN_TOO_MANY_TAGS"
    QUERY_EXECUTION_FAILED = "VEODYN_QUERY_EXECUTION_FAILED"
    REDASH_UNREACHABLE = "VEODYN_REDASH_UNREACHABLE"
    WAREHOUSE_UNREACHABLE = "VEODYN_WAREHOUSE_UNREACHABLE"
    WAREHOUSE_NOT_CONFIGURED = "VEODYN_WAREHOUSE_NOT_CONFIGURED"
    AI_NOT_CONFIGURED = "VEODYN_AI_NOT_CONFIGURED"
    AI_PROVIDER_FAILED = "VEODYN_AI_PROVIDER_FAILED"
    AI_UNGROUNDED = "VEODYN_AI_UNGROUNDED"
    AI_DATASET_NOT_QUERYABLE = "VEODYN_AI_DATASET_NOT_QUERYABLE"
    PUBLISHED_FEED_NOT_FOUND = "VEODYN_PUBLISHED_FEED_NOT_FOUND"
    PUBLISHED_FEED_SLUG_TAKEN = "VEODYN_PUBLISHED_FEED_SLUG_TAKEN"
    PUBLISHED_FEED_BINDING_INVALID = "VEODYN_PUBLISHED_FEED_BINDING_INVALID"
    PUBLISHED_FEED_QUERY_UNREADABLE = "VEODYN_PUBLISHED_FEED_QUERY_UNREADABLE"
    PUBLISHED_FEED_NO_RESULT = "VEODYN_PUBLISHED_FEED_NO_RESULT"
    PUBLIC_FEED_NOT_FOUND = "VEODYN_PUBLIC_FEED_NOT_FOUND"
    PUBLISHED_FEED_PUBLIC_ADDRESS_TAKEN = "VEODYN_PUBLISHED_FEED_PUBLIC_ADDRESS_TAKEN"
    PUBLIC_FEED_TOO_STALE = "VEODYN_PUBLIC_FEED_TOO_STALE"
    WAREHOUSE_SOURCE_UNRESOLVABLE = "VEODYN_WAREHOUSE_SOURCE_UNRESOLVABLE"
    MESSAGE_NOT_FOUND = "VEODYN_MESSAGE_NOT_FOUND"
    MESSAGE_ID_TAKEN = "VEODYN_MESSAGE_ID_TAKEN"
    MESSAGE_TRANSITION_REFUSED = "VEODYN_MESSAGE_TRANSITION_REFUSED"
    CONNECTOR_NOT_REGISTERED = "VEODYN_CONNECTOR_NOT_REGISTERED"
    CONNECTOR_NOT_CONFIGURED = "VEODYN_CONNECTOR_NOT_CONFIGURED"
    CONNECTOR_ALREADY_CONFIGURED = "VEODYN_CONNECTOR_ALREADY_CONFIGURED"
    CONNECTOR_CREDENTIALS_REFUSED = "VEODYN_CONNECTOR_CREDENTIALS_REFUSED"
    MESSAGE_EDIT_LOCKED = "VEODYN_MESSAGE_EDIT_LOCKED"
    MESSAGE_REVISION_STALE = "VEODYN_MESSAGE_REVISION_STALE"
    PUBLISHED_FEED_HAS_NO_STATIC_DATASET = "VEODYN_PUBLISHED_FEED_HAS_NO_STATIC_DATASET"
    PUBLISHED_FEED_ENTITY_LOOKUP_UNAVAILABLE = "VEODYN_PUBLISHED_FEED_ENTITY_LOOKUP_UNAVAILABLE"
    AI_TURN_TIMEOUT = "VEODYN_AI_TURN_TIMEOUT"
    AI_TURN_LOST = "VEODYN_AI_TURN_LOST"
    AI_TURN_CONFLICT = "VEODYN_AI_TURN_CONFLICT"
    AI_TOOL_RESULT_REJECTED = "VEODYN_AI_TOOL_RESULT_REJECTED"
    AI_CHAT_NOT_FOUND = "VEODYN_AI_CHAT_NOT_FOUND"
    AI_CHAT_UNAVAILABLE = "VEODYN_AI_CHAT_UNAVAILABLE"


class ApiError(Exception):
    def __init__(self, error_id: ErrorId, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.error_id = error_id
        self.message = message
        self.status_code = status_code


def _envelope(error_id: ErrorId, message: str, status_code: int) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": {"id": error_id.value, "message": message}})


def _actor_id(request: Request) -> int | None:
    identity = getattr(request.state, "identity", None)
    user_id = getattr(identity, "user_id", None)
    return user_id if isinstance(user_id, int) else None


def register_error_handlers(app: FastAPI) -> None:
    from veodyn_api.telemetry import capture_api_error

    @app.exception_handler(ApiError)
    def handle_api_error(request: Request, exc: Exception) -> JSONResponse:
        assert isinstance(exc, ApiError)
        if exc.status_code >= 500:
            capture_api_error(_actor_id(request), exc, {"route": request.url.path})
        return _envelope(exc.error_id, exc.message, exc.status_code)

    @app.exception_handler(Exception)
    def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
        capture_api_error(_actor_id(request), exc, {"route": request.url.path})
        logger.exception("unhandled error on %s", request.url.path)
        return _envelope(ErrorId.INTERNAL_ERROR, "internal error", 500)

    @app.exception_handler(RequestValidationError)
    def handle_validation_error(_: Request, exc: Exception) -> JSONResponse:
        assert isinstance(exc, RequestValidationError)
        detail: Any = exc.errors()
        first = detail[0] if detail else {}
        location = ".".join(str(part) for part in first.get("loc", ()))
        message = f"{location}: {first.get('msg', 'invalid request')}" if location else "invalid request"
        return _envelope(ErrorId.INVALID_REQUEST, message, 422)
