import importlib.util

from redash import settings
from redash.destinations import destinations

COMMUNITY_DESTINATIONS = [
    "redash.destinations.email",
    "redash.destinations.webhook",
]


def test_the_default_set_is_the_community_set():
    assert settings.default_destinations == COMMUNITY_DESTINATIONS


def test_no_module_backs_a_destination_this_edition_does_not_ship():
    assert importlib.util.find_spec("redash.destinations.slack") is None


def test_the_registry_this_process_built_matches_the_default_set():
    assert sorted(destinations) == ["email", "webhook"]
