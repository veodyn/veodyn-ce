import json
from pathlib import Path

from veodyn_api.services import published_feed_registry
from veodyn_api.services.gtfs_rt_serializer import REQUIRED_FIELDS, SUPPORTED_FIELDS

VOCABULARY = json.loads((Path(__file__).parent / "gtfs_field_vocabulary.json").read_text())


def test_the_registered_entities_are_the_ones_the_vocabulary_documents() -> None:
    assert set(published_feed_registry.entities("gtfs-rt")) == set(VOCABULARY["entities"])


def test_the_required_fields_are_the_ones_the_frontend_marks_required() -> None:
    for entity, fields in VOCABULARY["required"].items():
        assert sorted(REQUIRED_FIELDS.get(entity, ())) == sorted(fields)


def test_the_supported_fields_are_the_ones_the_frontend_offers() -> None:
    for entity, fields in VOCABULARY["supported"].items():
        assert sorted(SUPPORTED_FIELDS.get(entity, ())) == sorted(fields)
