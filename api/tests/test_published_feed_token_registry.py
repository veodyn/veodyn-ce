from sqlalchemy.orm import Session

from tests.publish_stubs import make_feed
from veodyn_api.models.published_feed import PublishedFeed
from veodyn_api.services.published_feed_token_registry import (
    register_feed_token_resolver,
    resolve_feed_for_token,
    restored_feed_token_resolvers,
)


def test_an_empty_registry_grants_nothing(db: Session) -> None:
    make_feed(db, org_slug="acme", slug="vehicles", visibility="private")

    assert resolve_feed_for_token(db, "vehicles", "any-token-at-all") is None


def test_a_registered_resolver_is_asked_and_its_feed_returned(db: Session) -> None:
    feed = make_feed(db, org_slug="acme", slug="vehicles", visibility="private")
    asked: list[tuple[str, str]] = []

    def resolver(session: Session, slug: str, token: str) -> PublishedFeed | None:
        asked.append((slug, token))
        return feed

    with restored_feed_token_resolvers():
        register_feed_token_resolver(resolver)

        assert resolve_feed_for_token(db, "vehicles", "t") is feed

    assert asked == [("vehicles", "t")]


def test_the_first_resolver_that_answers_wins_and_the_rest_are_not_asked(db: Session) -> None:
    first = make_feed(db, org_slug="acme", slug="vehicles", visibility="private")
    second = make_feed(db, org_slug="other", slug="internal", visibility="private")
    asked_second = False

    def answers_first(session: Session, slug: str, token: str) -> PublishedFeed | None:
        return first

    def answers_second(session: Session, slug: str, token: str) -> PublishedFeed | None:
        nonlocal asked_second
        asked_second = True
        return second

    with restored_feed_token_resolvers():
        register_feed_token_resolver(answers_first)
        register_feed_token_resolver(answers_second)

        assert resolve_feed_for_token(db, "vehicles", "t") is first

    assert asked_second is False


def test_a_resolver_answering_none_falls_through_to_the_next(db: Session) -> None:
    feed = make_feed(db, org_slug="acme", slug="vehicles", visibility="private")

    def knows_nothing(session: Session, slug: str, token: str) -> PublishedFeed | None:
        return None

    def knows_it(session: Session, slug: str, token: str) -> PublishedFeed | None:
        return feed

    with restored_feed_token_resolvers():
        register_feed_token_resolver(knows_nothing)
        register_feed_token_resolver(knows_it)

        assert resolve_feed_for_token(db, "vehicles", "t") is feed


def test_a_registration_does_not_outlive_its_block(db: Session) -> None:
    feed = make_feed(db, org_slug="acme", slug="vehicles", visibility="private")

    def resolver(session: Session, slug: str, token: str) -> PublishedFeed | None:
        return feed

    with restored_feed_token_resolvers():
        register_feed_token_resolver(resolver)
        assert resolve_feed_for_token(db, "vehicles", "t") is feed

    assert resolve_feed_for_token(db, "vehicles", "t") is None
