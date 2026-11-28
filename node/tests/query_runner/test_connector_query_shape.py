from unittest import TestCase

from redash.query_runner.connector_base import BaseResourceRunner
from redash.query_runner.connector_validation import parse_object_query


class ShapeProbe(BaseResourceRunner):
    resources = {"x": {}}

    def _fetch(self, resource, params):
        return [{"a": 1}], None


class TestParseObjectQuery(TestCase):
    def test_a_non_object_root_is_rejected_by_type_name(self):
        for text, kind in (("[]", "list"), ("null", "NoneType"), ('"h"', "str"), ("42", "int")):
            with self.subTest(text=text):
                config, params, error = parse_object_query(text)
                self.assertIsNone(config)
                self.assertEqual(error, f"Invalid query JSON: must be a JSON object, not {kind}")

    def test_a_non_object_params_is_rejected_including_falsy_ones(self):
        for literal, kind in (("[]", "list"), ('""', "str"), ("0", "int"), ("false", "bool")):
            with self.subTest(literal=literal):
                _c, _p, error = parse_object_query('{"resource": "x", "params": %s}' % literal)
                self.assertEqual(error, f"Invalid query JSON: 'params' must be a JSON object, not {kind}")

    def test_a_non_string_resource_is_rejected_by_type_name(self):
        for literal, kind in (
            ("false", "bool"),
            ("0", "int"),
            ("[]", "list"),
            ("{}", "dict"),
            ("[1]", "list"),
            ("1.5", "float"),
        ):
            with self.subTest(literal=literal):
                config, params, error = parse_object_query('{"resource": %s}' % literal)
                self.assertIsNone(config)
                self.assertIsNone(params)
                self.assertEqual(error, f"Invalid query JSON: 'resource' must be a string, not {kind}")

    def test_omitted_and_null_resource_both_keep_the_default_resource_behaviour(self):
        for text in ("{}", '{"resource": null}'):
            with self.subTest(text=text):
                config, _params, error = parse_object_query(text)
                self.assertIsNone(error)
                self.assertIsNone(config.get("resource"))

    def test_omitted_and_null_params_both_become_an_empty_dict(self):
        for text in ('{"resource": "x"}', '{"resource": "x", "params": null}'):
            with self.subTest(text=text):
                config, params, error = parse_object_query(text)
                self.assertIsNone(error)
                self.assertEqual(params, {})

    def test_malformed_json_keeps_its_existing_message(self):
        _c, _p, error = parse_object_query("{not json")
        self.assertIn("Invalid query JSON", error)


FAMILY_CONFIGS = {
    "airnow": {"base_url": "https://x.invalid/", "api_key": "k"},
    "caltrans_atms": {"base_url": "https://x.invalid/"},
    "gbfs": {},
    "geotab": {"server": "s", "database": "d", "username": "u", "password": "p"},
    "go511": {"api_key": "k"},
    "gofs": {},
    "gtfs_realtime": {},
    "gtfs_static": {"gtfs_url": "https://x.invalid/gtfs.zip"},
    "metrocloudalliance": {"base_url": "https://x.invalid/", "api_key": "k"},
    "nrel_afdc": {"api_key": "k"},
    "ntcip_dms": {"community": "c", "default_devices": '[{"name":"a","host":"10.0.0.1"}]'},
    "openweathermap": {"base_url": "https://x.invalid/", "app_id": "a"},
    "socaltransport": {},
    "static_geojson": {},
    "tmdd": {"endpoint_url": "https://c.invalid/c2cxml/", "organization_id": "ORG"},
    "tods": {"tods_url": "https://x.invalid/tods.zip"},
    "trafficland": {"base_url": "https://x.invalid/", "api_key": "k", "system": "s"},
    "waze": {},
    "wzdx": {"feed_url": "https://x.invalid/workzones.geojson"},
}


class TestEveryResourceRunnerKeepsTheContract(TestCase):
    def _family(self):
        from redash import settings
        from redash.query_runner import query_runners

        production = set(settings.default_query_runners)
        return {
            t: cls
            for t, cls in query_runners.items()
            if issubclass(cls, BaseResourceRunner) and cls.__module__ in production and not cls.deprecated
        }

    def test_the_config_map_covers_the_whole_live_family(self):
        self.assertEqual(set(self._family()), set(FAMILY_CONFIGS))

    def test_a_non_object_query_returns_an_error_from_every_runner(self):
        for type_name, cls in sorted(self._family().items()):
            for text in ("[]", "null", "42"):
                with self.subTest(runner=type_name, text=text):
                    try:
                        data, error = cls(FAMILY_CONFIGS[type_name]).run_query(text, None)
                    except Exception as e:  # noqa: BLE001
                        self.fail(f"{type_name} raised {type(e).__name__}: {e}")
                    self.assertIsNone(data)
                    self.assertIn("must be a JSON object", error)

    def test_a_non_string_resource_returns_an_error_from_every_runner(self):
        for type_name, cls in sorted(self._family().items()):
            for text in ('{"resource": false}', '{"resource": 0}', '{"resource": []}', '{"resource": {}}'):
                with self.subTest(runner=type_name, text=text):
                    try:
                        data, error = cls(FAMILY_CONFIGS[type_name]).run_query(text, None)
                    except Exception as e:  # noqa: BLE001
                        self.fail(f"{type_name} raised {type(e).__name__}: {e}")
                    self.assertIsNone(data)
                    self.assertIn("'resource' must be a string", error)

    def test_an_unhashable_resource_does_not_raise_out_of_any_runner(self):
        for type_name, cls in sorted(self._family().items()):
            with self.subTest(runner=type_name):
                try:
                    data, error = cls(FAMILY_CONFIGS[type_name]).run_query('{"resource": [1]}', None)
                except Exception as e:  # noqa: BLE001
                    self.fail(f"{type_name} raised {type(e).__name__}: {e}")
                self.assertIsNone(data)
                self.assertIn("'resource' must be a string", error)

    def test_ntcip_rejects_a_falsy_non_object_params_instead_of_polling(self):
        from redash.query_runner.ntcip_dms import NtcipDms

        for literal, kind in (("[]", "list"), ('""', "str"), ("0", "int"), ("false", "bool")):
            with self.subTest(literal=literal):
                runner = NtcipDms(FAMILY_CONFIGS["ntcip_dms"])
                data, error = runner.run_query('{"resource": "dms_identity", "params": %s}' % literal, None)
                self.assertIsNone(data)
                self.assertEqual(error, f"Invalid query JSON: 'params' must be a JSON object, not {kind}")
