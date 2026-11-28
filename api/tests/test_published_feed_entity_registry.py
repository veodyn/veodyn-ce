import pytest
import respx
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy.orm import Session

from tests.published_feed_route_stubs import ADMIN, BODY, as_user, auth, set_columns
from veodyn_api.schemas.published_feed import PublishedFeedIn
from veodyn_api.services import published_feed_registry


@respx.mock
def test_an_unregistered_entity_is_refused_naming_what_is_supported(
    api: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    as_user(ADMIN)
    set_columns(monkeypatch, ("bus", "lat", "lon"))

    response = api.post("/published-feeds", json={**BODY, "entity": "trip_updates"}, headers=auth())

    assert response.status_code == 422
    payload = response.json()
    assert payload["error"]["id"] == "VEODYN_INVALID_REQUEST"
    message = payload["error"]["message"]
    assert "trip_updates" in message
    assert "not a supported entity in this deployment" in message
    assert "vehicle_positions" in message


def test_community_seeds_the_entities_its_serializers_write() -> None:
    assert published_feed_registry.entities("gtfs-rt") == frozenset({"vehicle_positions"})
    assert published_feed_registry.entities("gbfs") == frozenset({"stations", "vehicles"})
    assert published_feed_registry.standards() == frozenset({"gtfs-rt", "gbfs"})


def test_a_name_registered_under_one_standard_is_not_registered_under_the_other() -> None:
    assert published_feed_registry.is_registered("stations", "gbfs")
    assert not published_feed_registry.is_registered("stations", "gtfs-rt")
    assert published_feed_registry.is_registered("vehicle_positions", "gtfs-rt")
    assert not published_feed_registry.is_registered("vehicle_positions", "gbfs")


def test_an_unknown_standard_reads_as_empty_rather_than_raising() -> None:
    assert published_feed_registry.entities("gtfs-static") == frozenset()
    assert not published_feed_registry.is_registered("shapes", "gtfs-static")


def test_versions_are_declared_per_standard() -> None:
    assert published_feed_registry.VERSIONS_BY_STANDARD["gtfs-rt"] == ("2.0",)
    assert published_feed_registry.VERSIONS_BY_STANDARD["gbfs"] == ("2.3", "3.0")


def test_a_one_argument_registration_still_means_gtfs_rt() -> None:
    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("trip_updates")

        assert published_feed_registry.is_registered("trip_updates", "gtfs-rt")
        assert not published_feed_registry.is_registered("trip_updates", "gbfs")


def test_restoring_undoes_a_widening_of_an_existing_standard() -> None:
    def snapshot() -> dict[str, frozenset[str]]:
        standards = published_feed_registry.standards()
        return {standard: published_feed_registry.entities(standard) for standard in standards}

    before = snapshot()

    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("trip_updates", "gtfs-rt")
        published_feed_registry.register_entity("geofencing_zones", "gbfs")

    assert snapshot() == before


def test_restoring_undoes_a_whole_new_standard() -> None:
    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("shapes", "gtfs-static")
        assert "gtfs-static" in published_feed_registry.standards()

    assert "gtfs-static" not in published_feed_registry.standards()


def test_registering_an_entity_through_the_pack_seam_widens_the_schema() -> None:
    body = {**BODY, "slug": "alerts", "entity": "trip_updates"}

    with pytest.raises(ValidationError, match="trip_updates"):
        PublishedFeedIn(**body)

    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("trip_updates")
        PublishedFeedIn(**body)

    with pytest.raises(ValidationError, match="trip_updates"):
        PublishedFeedIn(**body)
