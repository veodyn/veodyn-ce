import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.publish_stubs import attempt_row, make_feed
from tests.published_feed_token_stubs import (
    BYTES,
    CAP,
    GRANT,
    NOW,
    TOKEN,
    WRONG,
    bearer,
    granting,
    never_asked,
    private_feed,
    refusal,
)
from veodyn_api.routers import public_feeds


def test_with_no_resolver_registered_a_token_opens_nothing(api: TestClient, db: Session) -> None:
    unknown = api.get("/public/feeds/vehicles", params={"token": TOKEN})
    assert unknown.status_code == 404

    private_feed(db)

    refused = api.get("/public/feeds/vehicles", params={"token": TOKEN})
    header = api.get("/public/feeds/vehicles", headers=bearer(TOKEN))

    assert refusal(refused) == refusal(header) == refusal(unknown)
    assert BYTES not in refused.content


def test_a_public_feed_serves_normally_to_a_caller_presenting_a_token(api: TestClient, db: Session) -> None:
    feed = make_feed(db, org_slug="acme", slug="vehicles", visibility="public")
    db.add(attempt_row(feed, feed_bytes=BYTES))
    db.commit()

    with never_asked():
        with_query = api.get("/public/feeds/vehicles", params={"token": TOKEN})
        with_header = api.get("/public/feeds/vehicles", headers=bearer(TOKEN))

    assert with_query.status_code == with_header.status_code == 200
    assert with_query.content == with_header.content == BYTES
    assert with_query.headers["content-type"] == "application/x-protobuf"


def test_a_granted_token_in_the_query_string_serves_the_private_feed(api: TestClient, db: Session) -> None:
    private_feed(db)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN})

    assert response.status_code == 200
    assert response.content == BYTES
    assert response.headers["content-type"] == "application/x-protobuf"


def test_a_wrong_token_is_indistinguishable_from_an_unknown_slug(api: TestClient, db: Session) -> None:
    unknown = api.get("/public/feeds/vehicles", params={"token": WRONG})
    private_feed(db)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": WRONG})

    assert refusal(response) == refusal(unknown)


def test_a_resolver_answering_with_another_feed_is_refused(api: TestClient, db: Session) -> None:
    unknown = api.get("/public/feeds/vehicles", params={"token": TOKEN})
    private_feed(db)
    elsewhere = make_feed(db, org_slug="other", slug="internal", visibility="private")
    db.add(attempt_row(elsewhere, feed_bytes=b"someone-elses"))
    db.commit()

    with granting({TOKEN: ("other", "internal")}):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN})

    assert refusal(response) == refusal(unknown)
    assert b"someone-elses" not in response.content


def test_a_granted_feed_that_has_never_published_still_answers_the_404(api: TestClient, db: Session) -> None:
    make_feed(db, org_slug="acme", slug="vehicles", visibility="private")

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN})

    assert response.status_code == 404


def test_a_granted_feed_whose_current_attempt_holds_no_artifact_is_refused(api: TestClient, db: Session) -> None:
    feed = make_feed(db, org_slug="acme", slug="vehicles", visibility="private")
    db.add(attempt_row(feed, decision="blocked", feed_bytes=None))
    db.commit()

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN})

    assert response.status_code == 404


def test_a_stale_private_feed_answers_a_valid_token_with_the_same_503(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(public_feeds, "_now_epoch", lambda: NOW)
    private_feed(db, age=CAP + 1, on_error="last_good", cap=CAP)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": TOKEN})

    assert response.status_code == 503
    assert response.headers["retry-after"] == str(CAP)
    assert response.json()["error"]["id"] == "VEODYN_PUBLIC_FEED_TOO_STALE"
    assert BYTES not in response.content


def test_a_stale_private_feed_answers_a_wrong_token_with_the_404_and_not_the_503(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(public_feeds, "_now_epoch", lambda: NOW)
    unknown = api.get("/public/feeds/vehicles", params={"token": WRONG})
    private_feed(db, age=CAP + 1, on_error="last_good", cap=CAP)

    with granting(GRANT):
        response = api.get("/public/feeds/vehicles", params={"token": WRONG})

    assert refusal(response) == refusal(unknown)
    assert "retry-after" not in response.headers
