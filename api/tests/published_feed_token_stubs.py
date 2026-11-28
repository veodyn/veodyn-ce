from collections.abc import Iterator
from contextlib import contextmanager

import httpx
from sqlalchemy.orm import Session

from tests.publish_stubs import attempt_row, make_feed
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services import published_feed_token_registry

TOKEN = "s3cret"
WRONG = "not-the-token"

BYTES = b"\x0a\x02\x08\x01"
NOW = 100_000
CAP = 300

GRANT = {TOKEN: ("acme", "vehicles")}


def private_feed(db: Session, *, age: int = 0, on_error: str = "block", cap: int | None = None) -> None:
    feed = make_feed(
        db,
        org_slug="acme",
        slug="vehicles",
        visibility="private",
        on_error=on_error,
        last_good_max_age_seconds=cap,
    )
    db.add(attempt_row(feed, feed_bytes=BYTES, feed_timestamp=NOW - age))
    db.commit()


def bearer(token: str) -> dict[str, str]:
    return {"authorization": f"Bearer {token}"}


VOLATILE_HEADERS = frozenset({"date", "server"})


def refusal(response: httpx.Response) -> tuple[int, bytes, dict[str, str]]:
    headers = {name: value for name, value in response.headers.items() if name not in VOLATILE_HEADERS}
    return response.status_code, response.content, headers


@contextmanager
def granting(grants: dict[str, tuple[str, str]]) -> Iterator[None]:
    def resolve(db: Session, slug: str, token: str) -> PublishedFeed | None:
        target = grants.get(token)
        return None if target is None else db.get(PublishedFeed, target)

    with published_feed_token_registry.restored_feed_token_resolvers():
        published_feed_token_registry.register_feed_token_resolver(resolve)
        yield


@contextmanager
def never_asked() -> Iterator[None]:
    def resolve(db: Session, slug: str, token: str) -> PublishedFeed | None:
        raise AssertionError(f"a public feed at {slug!r} resolved through a token resolver")

    with published_feed_token_registry.restored_feed_token_resolvers():
        published_feed_token_registry.register_feed_token_resolver(resolve)
        yield
