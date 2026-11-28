import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.published_feed_token_stubs import (
    BYTES,
    GRANT,
    TOKEN,
    WRONG,
    bearer,
    granting,
    private_feed,
    refusal,
)
from veodyn_api.routers import public_feeds


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (f"Bearer {TOKEN}", TOKEN),
        (f"Bearer  {TOKEN}", TOKEN),
        (f"Bearer\t{TOKEN}", TOKEN),
        (f"Bearer {TOKEN}  ", TOKEN),
        (f"Bearer  {TOKEN}\t", TOKEN),
        (f"bearer {TOKEN}", TOKEN),
        (f"BEARER {TOKEN}", TOKEN),
        ("Bearer   ", None),
        ("Bearer", None),
        ("Bearer ", None),
        (f"Key {TOKEN}", None),
        (TOKEN, None),
        ("", None),
    ],
)
def test_the_bearer_credential_is_read_the_way_the_grammar_writes_it(header: str, expected: str | None) -> None:
    assert public_feeds._bearer_token(header) == expected


def test_the_same_token_in_an_authorization_bearer_header_serves_the_same_bytes(api: TestClient, db: Session) -> None:
    private_feed(db)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", headers=bearer(TOKEN))

    assert response.status_code == 200
    assert response.content == BYTES


def test_the_same_token_presented_both_ways_serves(api: TestClient, db: Session) -> None:
    private_feed(db)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN}, headers=bearer(TOKEN))

    assert response.status_code == 200
    assert response.content == BYTES


def test_a_padded_bearer_header_is_the_same_credential_as_the_query_token(api: TestClient, db: Session) -> None:
    private_feed(db)

    with granting(GRANT):
        header_only = api.get("/public/feeds/vehicles", headers={"authorization": f"Bearer  {TOKEN}"})
        alongside = api.get(
            "/public/feeds/vehicles",
            params={"token": TOKEN},
            headers={"authorization": f"Bearer  {TOKEN}"},
        )

    assert header_only.status_code == alongside.status_code == 200
    assert header_only.content == alongside.content == BYTES


def test_two_different_tokens_presented_at_once_are_refused_rather_than_arbitrated(
    api: TestClient, db: Session
) -> None:
    unknown = api.get("/public/feeds/vehicles", params={"token": TOKEN})
    private_feed(db)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN}, headers=bearer(WRONG))

    assert refusal(response) == refusal(unknown)
    assert BYTES not in response.content


def test_only_the_bearer_scheme_is_read_as_a_token(api: TestClient, db: Session) -> None:
    unknown = api.get("/public/feeds/vehicles")
    private_feed(db)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", headers={"authorization": f"Key {TOKEN}"})

    assert refusal(response) == refusal(unknown)
