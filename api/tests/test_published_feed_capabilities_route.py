import respx
from fastapi.testclient import TestClient

from tests.published_feed_route_stubs import ADMIN, MEMBER, as_user, auth
from veodyn_api.services import gbfs_vocabulary, publish_produce, published_feed_registry
from veodyn_api.services.publish_produce import Produced, Production


@respx.mock
def test_capabilities_reports_what_is_registered(api: TestClient) -> None:
    as_user(ADMIN)

    response = api.get("/published-feeds/capabilities", headers=auth())

    assert response.status_code == 200
    body = response.json()
    for entry in body["standards"]:
        entry.pop("timezones")
        entry.pop("entityNeeds")
    assert body == {
        "standards": [
            {"standard": "gbfs", "versions": ["2.3", "3.0"], "entities": ["stations", "vehicles"]},
            {"standard": "gtfs-rt", "versions": ["2.0"], "entities": ["vehicle_positions"]},
        ]
    }


@respx.mock
def test_every_community_entity_needs_a_query_and_a_column_map(api: TestClient) -> None:
    as_user(ADMIN)

    response = api.get("/published-feeds/capabilities", headers=auth())

    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    assert by_standard["gtfs-rt"]["entityNeeds"] == {
        "vehicle_positions": {"query": True, "staticReference": True, "columnMap": True, "retirementOnFailure": False},
    }
    assert by_standard["gbfs"]["entityNeeds"] == {
        "stations": {"query": True, "staticReference": False, "columnMap": True, "retirementOnFailure": False},
        "vehicles": {"query": True, "staticReference": False, "columnMap": True, "retirementOnFailure": False},
    }


@respx.mock
def test_an_entity_whose_producer_needs_no_query_reports_that(api: TestClient) -> None:
    as_user(ADMIN)

    def build_it_from_somewhere_else(production: Production) -> Produced:
        raise AssertionError("this producer exists to be asked about, never to run")

    with published_feed_registry.restored_entities(), publish_produce.restored_producers():
        published_feed_registry.register_entity("bulletins")
        publish_produce.register_producer(
            "gtfs-rt",
            "bulletins",
            build_it_from_somewhere_else,
            publish_produce.Needs(query=False, static_reference=True, column_map=False),
        )
        response = api.get("/published-feeds/capabilities", headers=auth())

    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    needs = by_standard["gtfs-rt"]["entityNeeds"]
    assert needs["bulletins"] == {
        "query": False,
        "staticReference": True,
        "columnMap": False,
        "retirementOnFailure": False,
    }
    assert needs["vehicle_positions"] == {
        "query": True,
        "staticReference": True,
        "columnMap": True,
        "retirementOnFailure": False,
    }


@respx.mock
def test_a_producer_that_may_not_keep_a_stale_artifact_reports_that(api: TestClient) -> None:
    as_user(ADMIN)

    def build_it_from_somewhere_else(production: Production) -> Produced:
        raise AssertionError("this producer exists to be asked about, never to run")

    with published_feed_registry.restored_entities(), publish_produce.restored_producers():
        published_feed_registry.register_entity("bulletins")
        publish_produce.register_producer(
            "gtfs-rt",
            "bulletins",
            build_it_from_somewhere_else,
            publish_produce.Needs(query=False, static_reference=True, column_map=False, retirement_on_failure=True),
        )
        response = api.get("/published-feeds/capabilities", headers=auth())

    needs = {entry["standard"]: entry for entry in response.json()["standards"]}["gtfs-rt"]["entityNeeds"]
    assert needs["bulletins"]["retirementOnFailure"] is True
    assert needs["vehicle_positions"]["retirementOnFailure"] is False


@respx.mock
def test_an_entity_with_no_producer_registered_still_reports_its_standard_default(api: TestClient) -> None:
    as_user(ADMIN)

    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("trip_updates")
        response = api.get("/published-feeds/capabilities", headers=auth())

    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    assert by_standard["gtfs-rt"]["entityNeeds"]["trip_updates"] == {
        "query": True,
        "staticReference": True,
        "columnMap": True,
        "retirementOnFailure": False,
    }


@respx.mock
def test_gbfs_timezones_come_from_the_schema_that_judges_a_publish(api: TestClient) -> None:
    as_user(ADMIN)

    response = api.get("/published-feeds/capabilities", headers=auth())

    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    timezones = by_standard["gbfs"]["timezones"]
    assert timezones == sorted(timezones)
    for name in ("UTC", "America/Los_Angeles", "Europe/Berlin", "Asia/Tokyo"):
        assert name in timezones
    assert "America/Nowhere" not in timezones
    assert by_standard["gtfs-rt"]["timezones"] == []


@respx.mock
def test_an_unreadable_schema_reports_no_timezones_rather_than_failing(api: TestClient) -> None:
    as_user(ADMIN)
    versions = published_feed_registry.VERSIONS_BY_STANDARD["gbfs"]
    published_feed_registry.VERSIONS_BY_STANDARD["gbfs"] = (*versions, "9.9")
    gbfs_vocabulary._gbfs_timezones.cache_clear()
    try:
        response = api.get("/published-feeds/capabilities", headers=auth())
    finally:
        published_feed_registry.VERSIONS_BY_STANDARD["gbfs"] = versions
        gbfs_vocabulary._gbfs_timezones.cache_clear()

    assert response.status_code == 200
    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    assert by_standard["gbfs"]["timezones"] == []
    assert by_standard["gbfs"]["entities"] == ["stations", "vehicles"]


@respx.mock
def test_widening_the_registry_widens_what_this_endpoint_reports(api: TestClient) -> None:
    as_user(ADMIN)

    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("trip_updates")
        response = api.get("/published-feeds/capabilities", headers=auth())

    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    assert by_standard["gtfs-rt"]["entities"] == ["trip_updates", "vehicle_positions"]
    assert by_standard["gbfs"]["entities"] == ["stations", "vehicles"]


@respx.mock
def test_a_standard_only_a_pack_registers_appears_with_no_declared_versions(api: TestClient) -> None:
    as_user(ADMIN)

    with published_feed_registry.restored_entities():
        published_feed_registry.register_entity("shapes", "gtfs-static")
        response = api.get("/published-feeds/capabilities", headers=auth())

    by_standard = {entry["standard"]: entry for entry in response.json()["standards"]}
    assert by_standard["gtfs-static"] == {
        "standard": "gtfs-static",
        "versions": [],
        "entities": ["shapes"],
        "entityNeeds": {
            "shapes": {
                "query": True,
                "staticReference": False,
                "columnMap": True,
                "retirementOnFailure": False,
            }
        },
        "timezones": [],
    }


@respx.mock
def test_any_org_member_may_read_capabilities(api: TestClient) -> None:
    as_user(MEMBER)

    response = api.get("/published-feeds/capabilities", headers=auth("mo"))

    assert response.status_code == 200
