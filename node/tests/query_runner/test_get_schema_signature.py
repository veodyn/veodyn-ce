import inspect
import unittest

from redash import settings
from redash.query_runner.registry import import_query_runners, query_runners


class TestGetSchemaSignature(unittest.TestCase):
    def test_every_registered_runner_get_schema_accepts_get_stats_as_refresh_schema_passes_it(self):
        import_query_runners(settings.QUERY_RUNNERS)
        refusing = sorted(
            runner_type
            for runner_type, runner_class in query_runners.items()
            if "get_stats" not in inspect.signature(runner_class.get_schema).parameters
        )
        self.assertTrue(query_runners)
        self.assertEqual(refusing, [])
