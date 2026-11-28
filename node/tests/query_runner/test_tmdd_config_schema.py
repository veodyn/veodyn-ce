from unittest import TestCase

from redash.query_runner.tmdd import TMDD
from redash.utils.configuration import ConfigurationContainer

VALID = {
    "endpoint_url": "https://c2c.example.org/tmdd",
    "organization_id": "ORG-1",
}

ADVERTISED_LIMITS = {"username": 32, "password": 256, "organization_id": 32}


class TestTMDDConfiguration(TestCase):
    def test_type_and_name(self):
        self.assertEqual(TMDD.type(), "tmdd")
        self.assertEqual(TMDD.name(), "TMDD Center-to-Center")

    def test_schema_declares_the_documented_fields_and_only_password_is_secret(self):
        schema = TMDD.configuration_schema()
        for name in (
            "endpoint_url",
            "username",
            "password",
            "organization_id",
            "tmdd_version",
            "soap_action",
            "message_type_id",
            "message_type_version",
            "verify_tls",
            "ca_bundle",
            "max_response_mb",
            "max_records",
        ):
            self.assertIn(name, schema["properties"])
        self.assertEqual(set(schema["secret"]), {"password"})
        self.assertEqual(set(schema["required"]), {"endpoint_url", "organization_id"})

    def test_the_password_field_advertises_the_limit_the_schema_actually_enforces(self):
        description = TMDD.configuration_schema()["properties"]["password"]["description"]
        self.assertIn("256", description)
        self.assertNotIn("32", description)

    def test_every_advertised_character_limit_is_declared_as_a_max_length(self):
        properties = TMDD.configuration_schema()["properties"]
        for name, maximum in ADVERTISED_LIMITS.items():
            with self.subTest(field=name):
                self.assertEqual(properties[name]["maxLength"], maximum)

    def test_a_required_field_still_carries_the_shared_min_length(self):
        self.assertEqual(TMDD.configuration_schema()["properties"]["organization_id"]["minLength"], 1)

    def test_the_optional_credentials_carry_no_min_length(self):
        properties = TMDD.configuration_schema()["properties"]
        for name in ("username", "password"):
            with self.subTest(field=name):
                self.assertNotIn("minLength", properties[name])


class TestTheLimitsAreEnforcedAndNotOnlyDocumented(TestCase):
    def container(self, **overrides):
        config = dict(VALID, username="u", password="p")
        config.update(overrides)
        return ConfigurationContainer(config, TMDD.configuration_schema())

    def test_a_value_one_character_over_its_limit_is_refused(self):
        for name, maximum in ADVERTISED_LIMITS.items():
            with self.subTest(field=name):
                self.assertFalse(self.container(**{name: "x" * (maximum + 1)}).is_valid())

    def test_a_value_exactly_at_its_limit_is_accepted(self):
        for name, maximum in ADVERTISED_LIMITS.items():
            with self.subTest(field=name):
                self.assertTrue(self.container(**{name: "x" * maximum}).is_valid())

    def test_the_anonymous_case_still_saves(self):
        self.assertTrue(self.container(username="", password="").is_valid())

    def test_an_empty_required_field_is_still_refused(self):
        self.assertFalse(self.container(organization_id="").is_valid())


class TestTheDocumentedFieldText(TestCase):
    def test_the_undefined_header_fields_say_this_bundle_does_not_define_them(self):
        properties = TMDD.configuration_schema()["properties"]
        for name in ("message_type_id", "message_type_version"):
            with self.subTest(field=name):
                self.assertIn("does not define", properties[name]["description"])

    def test_tmdd_version_is_an_enum_with_exactly_one_value(self):
        self.assertEqual(TMDD.configuration_schema()["properties"]["tmdd_version"]["enum"], ["3.03d"])

    def test_the_documented_defaults_are_the_ones_the_form_offers(self):
        properties = TMDD.configuration_schema()["properties"]
        self.assertEqual(properties["tmdd_version"]["default"], "3.03d")
        self.assertEqual(properties["soap_action"]["default"], "")
        self.assertEqual(properties["message_type_id"]["default"], 1)
        self.assertEqual(properties["message_type_version"]["default"], 1)
        self.assertEqual(properties["verify_tls"]["default"], True)
        self.assertEqual(properties["max_response_mb"]["default"], 10)
        self.assertEqual(properties["max_records"]["default"], 10000)

    def test_the_optional_credential_and_ca_bundle_fields_carry_no_default(self):
        properties = TMDD.configuration_schema()["properties"]
        for name in ("username", "password", "ca_bundle"):
            with self.subTest(field=name):
                self.assertNotIn("default", properties[name])

    def test_soap_action_documents_both_readings_of_the_wsdl_attribute(self):
        description = TMDD.configuration_schema()["properties"]["soap_action"]["description"]
        self.assertIn("''", description)
