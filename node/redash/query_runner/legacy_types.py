from redash.query_runner import query_runners, register

TYPE_RENAMES = {
    "riits_airnow": "airnow",
    "riits_gbfs": "gbfs",
    "riits_geotab": "geotab",
    "riits_go511": "go511",
    "riits_mca": "metrocloudalliance",
    "riits_openweathermap": "openweathermap",
    "riits_socaltransport": "socaltransport",
    "riits_trafficland": "trafficland",
    "riits_waze": "waze",
}

RETIRED_TYPES = ("riits_nextbus", "riits_twitter")

NEEDS_MANUAL_MIGRATION: dict[str, str] = {}

PACK_PROVIDED_TYPES = {
    "riits_api": (
        "provided by the veodyn-pack-riits distribution; install it in the image "
        "and name veodyn_pack_riits.query_runner.riits_api in "
        "REDASH_ADDITIONAL_QUERY_RUNNERS, or these data sources cannot run"
    ),
    "riits_gtfsrt": (
        "provided by the veodyn-pack-riits distribution; install it in the image "
        "and name veodyn_pack_riits.query_runner.riits_gtfsrt in "
        "REDASH_ADDITIONAL_QUERY_RUNNERS, or these data sources cannot run. Kept "
        "rather than migrated to gtfs_realtime: it serves two feeds and two "
        "resources that the community connector cannot represent as one row."
    ),
    "riits_geojson": (
        "provided by the veodyn-pack-riits distribution; install it in the image "
        "and name veodyn_pack_riits.query_runner.riits_geojson in "
        "REDASH_ADDITIONAL_QUERY_RUNNERS, or these data sources cannot run. Kept "
        "rather than migrated to static_geojson: it reads layer data bundled beside "
        "itself, which moved into the same pack."
    ),
}


def _alias(base, old_type):
    class Legacy(base):
        deprecated = True

        @classmethod
        def type(cls):
            return old_type

        @classmethod
        def name(cls):
            return f"{base.name()} (legacy {old_type})"

    Legacy.__name__ = f"Legacy{base.__name__}"
    Legacy.__qualname__ = Legacy.__name__
    register(Legacy)
    return Legacy


def register_legacy_aliases():
    for old_type, new_type in TYPE_RENAMES.items():
        base = query_runners.get(new_type)
        if base is not None:
            _alias(base, old_type)
