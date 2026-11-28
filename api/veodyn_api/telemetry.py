import logging
from typing import Any

from posthog import Posthog

from veodyn_api.errors import ApiError
from veodyn_api.settings import Settings, get_settings

logger = logging.getLogger(__name__)

_posthog: Any = None


def telemetry_enabled(settings: Settings) -> bool:
    return not settings.disable_telemetry and bool(settings.posthog_key) and bool(settings.posthog_host)


def _client() -> Any:
    global _posthog
    settings = get_settings()
    if not telemetry_enabled(settings):
        return None
    if _posthog is None:
        _posthog = Posthog(settings.posthog_key, host=settings.posthog_host)
    return _posthog


def reset_client() -> None:
    global _posthog
    _posthog = None


def capture_api_error(actor_id: int | None, error: BaseException, props: dict[str, object]) -> None:
    client = _client()
    if client is None:
        return
    error_id = error.error_id.value if isinstance(error, ApiError) else ""
    try:
        client.capture_exception(
            error,
            distinct_id=str(actor_id) if actor_id is not None else "anonymous",
            properties={**props, "errorId": error_id},
        )
    except Exception:
        logger.warning("telemetry capture failed", exc_info=True)
