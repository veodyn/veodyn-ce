import hashlib
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated, Any

from fastapi import Depends, Header

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash import RedashClient
from veodyn_api.settings import Settings, get_settings


@dataclass(frozen=True)
class Identity:
    user_id: int
    name: str
    email: str
    groups: list[int]
    permissions: list[str]
    org_slug: str

    @property
    def is_admin(self) -> bool:
        return "admin" in self.permissions


def identity_credential(cookie: str | None, authorization: str | None) -> tuple[str | None, str | None]:
    if cookie:
        return cookie, None
    return None, authorization


def caller_api_key(authorization: str | None) -> str | None:
    if not authorization:
        return None
    header = authorization.strip()
    _, _, token = header.partition(" ")
    return token.strip() or header


def caller_credential(cookie: str | None, authorization: str | None) -> tuple[str | None, str | None]:
    session_cookie, session_authorization = identity_credential(cookie, authorization)
    return caller_api_key(session_authorization), session_cookie


@lru_cache
def get_redash_client() -> RedashClient:
    return RedashClient(get_settings().redash_url)


_session_cache: dict[str, tuple[float, Identity]] = {}

_SESSION_CACHE_PRUNE_AT = 1024


def _cache_key(cookie: str | None, authorization: str | None) -> str:
    return hashlib.sha256(f"{cookie or ''}|{authorization or ''}".encode()).hexdigest()


def _store_identity(key: str, identity: Identity, ttl_seconds: float, now: float) -> None:
    if len(_session_cache) >= _SESSION_CACHE_PRUNE_AT:
        expired = [cached_key for cached_key, (expires_at, _) in _session_cache.items() if expires_at <= now]
        for cached_key in expired:
            del _session_cache[cached_key]
    _session_cache[key] = (now + ttl_seconds, identity)


def _identity_from_payload(payload: dict[str, Any]) -> Identity:
    user = payload.get("user") or {}
    user_id = user.get("id")
    if user_id is None:
        raise ApiError(
            ErrorId.FORBIDDEN,
            "this credential has no user identity; use a signed-in session or a user API key",
            status_code=403,
        )
    org_slug = payload.get("org_slug")
    if not org_slug:
        raise ApiError(
            ErrorId.FORBIDDEN,
            "redash did not report an organization for this credential",
            status_code=403,
        )
    return Identity(
        user_id=int(user_id),
        name=str(user.get("name", "")),
        email=str(user.get("email", "")),
        groups=[int(group) for group in user.get("groups", [])],
        permissions=[str(permission) for permission in user.get("permissions", [])],
        org_slug=str(org_slug),
    )


def require_identity(
    settings: Annotated[Settings, Depends(get_settings)],
    redash: Annotated[RedashClient, Depends(get_redash_client)],
    cookie: Annotated[str | None, Header()] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> Identity:
    if not cookie and not authorization:
        raise ApiError(ErrorId.UNAUTHENTICATED, "no credential on the request", status_code=401)

    session_cookie, session_authorization = identity_credential(cookie, authorization)
    key = _cache_key(session_cookie, session_authorization)
    now = time.monotonic()
    cached = _session_cache.get(key)
    if cached is not None and cached[0] > now:
        return cached[1]

    identity = _identity_from_payload(redash.get_session(session_cookie, session_authorization))
    _store_identity(key, identity, settings.session_cache_ttl_seconds, now)
    return identity


def clear_session_cache() -> None:
    _session_cache.clear()
