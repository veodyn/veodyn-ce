from tests.feed_field_vocabulary import FIELD_VOCABULARY, offered, required
from veodyn_api.services import published_feed_registry
from veodyn_api.services.gtfs_rt_serializer import REQUIRED_FIELDS, SUPPORTED_FIELDS


def test_the_registered_entities_are_the_ones_the_app_offers() -> None:
    assert set(published_feed_registry.entities("gtfs-rt")) == set(FIELD_VOCABULARY["gtfs-rt"])


def test_the_required_fields_are_the_ones_the_app_marks_required() -> None:
    for entity in FIELD_VOCABULARY["gtfs-rt"]:
        assert sorted(REQUIRED_FIELDS.get(entity, ())) == sorted(required("gtfs-rt", entity))


def test_the_supported_fields_are_the_ones_the_app_offers() -> None:
    for entity in FIELD_VOCABULARY["gtfs-rt"]:
        assert sorted(SUPPORTED_FIELDS.get(entity, ())) == sorted(offered("gtfs-rt", entity))
