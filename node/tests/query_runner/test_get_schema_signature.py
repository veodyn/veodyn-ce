import inspect
import unittest

from redash import settings
from redash.query_runner.registry import import_query_runners, query_runners


def _accepts_get_stats(runner_class):
    try:
        inspect.signature(runner_class.get_schema).bind(None, get_stats=True)
    except TypeError:
        return False
    return True


class TestGetSchemaSignature(unittest.TestCase):
    def test_every_registered_runner_get_schema_accepts_get_stats_as_refresh_schema_passes_it(self):
        import_query_runners(settings.QUERY_RUNNERS)
        refusing = sorted(
            runner_type for runner_type, runner_class in query_runners.items() if not _accepts_get_stats(runner_class)
        )
        self.assertTrue(query_runners)
        self.assertEqual(refusing, [])
