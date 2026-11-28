from collections.abc import Callable, Iterator
from contextlib import contextmanager

from sqlalchemy.orm import Session

from veodyn_api.models.published_feed import PublishedFeed

FeedTokenResolver = Callable[[Session, str, str], PublishedFeed | None]
"""(db, slug, token) -> the feed this token grants at this slug, or None."""

_RESOLVERS: list[FeedTokenResolver] = []


def register_feed_token_resolver(resolver: FeedTokenResolver) -> None:
    _RESOLVERS.append(resolver)


def resolve_feed_for_token(db: Session, slug: str, token: str) -> PublishedFeed | None:
    for resolver in _RESOLVERS:
        feed = resolver(db, slug, token)
        if feed is not None:
            return feed
    return None


@contextmanager
def restored_feed_token_resolvers() -> Iterator[None]:
    saved = list(_RESOLVERS)
    try:
        yield
    finally:
        _RESOLVERS[:] = saved
