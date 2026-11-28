from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.publish_stubs import attempt_row, gbfs_feed
from tests.published_feed_token_stubs import TOKEN, WRONG, bearer, granting, refusal

STATION_STATUS: dict[str, Any] = {"last_updated": 1, "ttl": 0, "version": "2.3", "data": {"stations": []}}
GBFS_FILES: dict[str, Any] = {
    "gbfs.json": {"last_updated": 1, "ttl": 0, "version": "2.3", "data": {"en": {"feeds": []}}},
    "station_status.json": STATION_STATUS,
}

MEMBER = "/public/feeds/bikes/station_status.json"
GRANT = {TOKEN: ("acme", "bikes")}


def private_gbfs(db: Session) -> None:
    feed = gbfs_feed(db, org_slug="acme", slug="bikes", visibility="private")
    row = attempt_row(feed, feed_bytes=None)
    row.feed_files = GBFS_FILES
    db.add(row)
    db.commit()


def test_with_no_resolver_registered_a_token_opens_no_member_file(api: TestClient, db: Session) -> None:
    unknown = api.get(MEMBER, params={"token": TOKEN})
    assert unknown.status_code == 404

    private_gbfs(db)

    refused = api.get(MEMBER, params={"token": TOKEN})
    header = api.get(MEMBER, headers={"authorization": f"Bearer {TOKEN}"})

    assert refused.status_code == header.status_code == 404
    assert refused.json() == header.json() == unknown.json()
    assert "stations" not in refused.text


def test_a_granted_token_serves_the_member_file_by_either_transport(api: TestClient, db: Session) -> None:
    private_gbfs(db)

    with granting(GRANT):
        query = api.get(MEMBER, params={"token": TOKEN})
        header = api.get(MEMBER, headers={"authorization": f"Bearer {TOKEN}"})
        discovery = api.get("/public/feeds/bikes", params={"token": TOKEN})

    assert query.status_code == header.status_code == 200
    assert query.json() == header.json() == STATION_STATUS
    assert query.headers["content-type"].startswith("application/json")
    assert discovery.status_code == 200
    assert discovery.json() == GBFS_FILES["gbfs.json"]


def test_both_transports_at_once_serve_the_member_file_when_they_agree(api: TestClient, db: Session) -> None:
    private_gbfs(db)

    with granting(GRANT):
        response = api.get(MEMBER, params={"token": TOKEN}, headers=bearer(TOKEN))

    assert response.status_code == 200
    assert response.json() == STATION_STATUS


def test_two_different_tokens_on_a_member_file_are_refused(api: TestClient, db: Session) -> None:
    unknown = api.get(MEMBER, params={"token": TOKEN})
    private_gbfs(db)

    with granting(GRANT):
        response = api.get(MEMBER, params={"token": TOKEN}, headers=bearer(WRONG))

    assert refusal(response) == refusal(unknown)
    assert "stations" not in response.text


def test_a_wrong_token_on_a_member_file_is_the_unknown_slug_404(api: TestClient, db: Session) -> None:
    unknown = api.get(MEMBER, params={"token": WRONG})
    private_gbfs(db)

    with granting(GRANT):
        response = api.get(MEMBER, params={"token": WRONG})

    assert response.status_code == unknown.status_code == 404
    assert response.json() == unknown.json()
    assert response.content == unknown.content


def test_a_granted_token_does_not_open_a_file_outside_the_published_set(api: TestClient, db: Session) -> None:
    private_gbfs(db)

    with granting(GRANT):
        missing = api.get("/public/feeds/bikes/free_bike_status.json", params={"token": TOKEN})
        wrong_token = api.get("/public/feeds/bikes/free_bike_status.json", params={"token": WRONG})

    assert missing.status_code == 404
    assert missing.json() == wrong_token.json()
