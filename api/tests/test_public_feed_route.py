import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from tests.publish_stubs import attempt_row, make_feed
from veodyn_api.services.publish_engine import current_artifact

PUBLIC_SLUG_INDEX = "uq_published_feed_public_slug"
RECREATE_PUBLIC_SLUG_INDEX = (
    f"CREATE UNIQUE INDEX {PUBLIC_SLUG_INDEX} ON published_feed (slug) WHERE visibility = 'public'"
)


def test_a_public_feed_serves_its_current_bytes_with_gtfs_rt_content_type(api: TestClient, db: Session) -> None:
    feed = make_feed(db, org_slug="acme", slug="vehicles", visibility="public")
    db.add(attempt_row(feed, feed_bytes=b"\x0a\x02\x08\x01"))
    db.commit()
    assert current_artifact(db, feed) is not None

    response = api.get("/public/feeds/vehicles")

    assert response.status_code == 200
    assert response.content == b"\x0a\x02\x08\x01"
    assert response.headers["content-type"] == "application/x-protobuf"


def test_a_private_feed_an_unknown_slug_and_a_never_published_feed_answer_the_identical_404(
    api: TestClient, db: Session
) -> None:
    unknown = api.get("/public/feeds/vehicles")
    assert unknown.status_code == 404

    never_published = make_feed(db, org_slug="declared-only", slug="vehicles", visibility="public")
    assert current_artifact(db, never_published) is None
    dark = api.get("/public/feeds/vehicles")
    assert dark.status_code == 404
    assert dark.json() == unknown.json()
    db.delete(never_published)
    db.commit()

    private_but_published = make_feed(db, org_slug="stays-private", slug="vehicles", visibility="private")
    db.add(attempt_row(private_but_published, feed_bytes=b"secret"))
    db.commit()
    assert current_artifact(db, private_but_published) is not None
    private_response = api.get("/public/feeds/vehicles")
    assert private_response.status_code == 404
    assert private_response.json() == unknown.json()


def test_two_orgs_cannot_hold_the_same_public_slug_at_all(api: TestClient, db: Session) -> None:
    first = make_feed(db, org_slug="org-a", slug="shared", visibility="public")
    db.add(attempt_row(first, feed_bytes=b"from-a"))
    db.commit()

    with pytest.raises(IntegrityError, match="uq_published_feed_public_slug"):
        make_feed(db, org_slug="org-b", slug="shared", visibility="public")
    db.rollback()

    response = api.get("/public/feeds/shared")
    assert response.status_code == 200
    assert response.content == b"from-a"


def test_a_collision_where_only_one_side_ever_published_is_still_refused(api: TestClient, db: Session) -> None:
    db.execute(text(f"DROP INDEX {PUBLIC_SLUG_INDEX}"))
    try:
        published = make_feed(db, org_slug="org-a", slug="shared", visibility="public")
        db.add(attempt_row(published, feed_bytes=b"from-a"))
        make_feed(db, org_slug="org-b", slug="shared", visibility="public")
        db.commit()

        response = api.get("/public/feeds/shared")

        assert response.status_code == 404
        assert response.content != b"from-a"
    finally:
        db.rollback()
        db.execute(text("TRUNCATE publish_attempt, published_feed RESTART IDENTITY CASCADE"))
        db.execute(text(RECREATE_PUBLIC_SLUG_INDEX))
        db.commit()


def test_the_same_slug_stays_free_for_two_orgs_while_both_are_private(api: TestClient, db: Session) -> None:
    first = make_feed(db, org_slug="org-a", slug="internal", visibility="private")
    second = make_feed(db, org_slug="org-b", slug="internal", visibility="private")
    db.add_all([attempt_row(first, feed_bytes=b"a"), attempt_row(second, feed_bytes=b"b")])
    db.commit()

    assert api.get("/public/feeds/internal").status_code == 404
