from pathlib import Path
from unittest import TestCase

from redash import settings
from redash.query_runner import query_runners

MANIFEST_PATH = Path(__file__).resolve().parent / "db_logo_manifest.txt"

PRODUCTION_RUNNER_MODULES = set(settings.default_query_runners)


def registered_types():
    return {
        runner_type
        for runner_type, cls in query_runners.items()
        if cls.__module__ in PRODUCTION_RUNNER_MODULES and not getattr(cls, "deprecated", False)
    }


def manifest_types():
    if not MANIFEST_PATH.exists():
        raise AssertionError(f"db logo manifest not found at {MANIFEST_PATH}")
    lines = MANIFEST_PATH.read_text().splitlines()
    return {line.strip() for line in lines if line.strip() and not line.strip().startswith("#")}


class TestDbLogoAssets(TestCase):
    def test_manifest_matches_the_live_registry(self):
        registered = registered_types()
        manifest = manifest_types()

        missing_from_manifest = sorted(registered - manifest)
        stale_in_manifest = sorted(manifest - registered)

        self.assertEqual(
            missing_from_manifest,
            [],
            f"registered but missing from {MANIFEST_PATH.name}: {', '.join(missing_from_manifest)}",
        )
        self.assertEqual(
            stale_in_manifest,
            [],
            f"in {MANIFEST_PATH.name} but no longer registered: {', '.join(stale_in_manifest)}",
        )

    def test_registry_is_not_trivially_empty(self):
        self.assertGreater(len(registered_types()), 30)
