import inspect
from unittest import TestCase

from redash import settings
from redash.query_runner import (
    query_runners,
    tmdd,
    tmdd_config,
    tmdd_decode,
    tmdd_request,
    tmdd_rows,
    tmdd_transport,
    tmdd_xml,
)
from redash.query_runner.tmdd import TMDD

TMDD_MODULE = "redash.query_runner.tmdd"

TMDD_MODULES = (tmdd, tmdd_config, tmdd_decode, tmdd_request, tmdd_rows, tmdd_transport, tmdd_xml)

BANNED_OPERATIONS = ("dlDMSControlRequest", "dlDeviceCancelControlRequest", "ControlRequest")


class TestTMDDIsRegistered(TestCase):
    def test_the_module_ships_in_the_default_runner_list(self):
        self.assertIn(TMDD_MODULE, settings.default_query_runners)

    def test_the_type_resolves_to_this_runner_from_a_shipped_module(self):
        self.assertIs(query_runners.get(TMDD.type()), TMDD)
        self.assertIn(query_runners[TMDD.type()].__module__, set(settings.default_query_runners))

    def test_the_runner_is_not_deprecated(self):
        self.assertFalse(TMDD.deprecated)


class TestTMDDStaysReadOnly(TestCase):
    def test_no_module_contains_a_write_or_control_code_path(self):
        for module in TMDD_MODULES:
            source = inspect.getsource(module)
            for banned in BANNED_OPERATIONS:
                with self.subTest(module=module.__name__, operation=banned):
                    self.assertNotIn(banned, source)

    def test_the_scan_reads_source_a_control_operation_could_hide_in(self):
        sources = {module.__name__: inspect.getsource(module) for module in TMDD_MODULES}
        self.assertEqual(len(sources), 7)
        self.assertIn("eventRequestMsg", sources["redash.query_runner.tmdd_request"])
        self.assertIn("deviceInformationRequestMsg", sources["redash.query_runner.tmdd_request"])
