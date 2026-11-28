import os
import unittest
from xml.etree import ElementTree

from tests.query_runner.tmdd_fixtures import (
    KNOWN_GOOD_DMS_INVENTORY_REQUEST,
    KNOWN_GOOD_EVENTS_REQUEST,
)

BUNDLE = os.environ.get("TMDD_BUNDLE_DIR", "/tmp/tmdd")

_schema = None

DEFAULT_XMLNS_DMS_INVENTORY_REQUEST = KNOWN_GOOD_DMS_INVENTORY_REQUEST.replace(
    '<tmdd:deviceInformationRequestMsg xmlns:tmdd="http://www.tmdd.org/303/messages">',
    '<deviceInformationRequestMsg xmlns="http://www.tmdd.org/303/messages">',
).replace("</tmdd:deviceInformationRequestMsg>", "</deviceInformationRequestMsg>")

_AUTHENTICATION_WITH_LONG_PASSWORD = (
    "<authentication><user-id>u</user-id><password>" + "p" * 300 + "</password></authentication>"
)
EVENTS_REQUEST_WITH_300_CHAR_PASSWORD = KNOWN_GOOD_EVENTS_REQUEST.replace(
    "<request-header>", _AUTHENTICATION_WITH_LONG_PASSWORD + "<request-header>", 1
)


def bundle_available():
    return os.path.isfile(os.path.join(BUNDLE, "TMDD.xsd"))


def schema():
    global _schema
    if _schema is None:
        import xmlschema

        _schema = xmlschema.XMLSchema(os.path.join(BUNDLE, "TMDD.xsd"))
    return _schema


def assert_conforms(xml, element_local_name):
    if not bundle_available():
        raise unittest.SkipTest(f"TMDD bundle not present at {BUNDLE}")
    root = ElementTree.fromstring(xml)
    actual = root.tag.rpartition("}")[2]
    if actual != element_local_name:
        raise AssertionError(f"root element is {actual!r}, expected {element_local_name!r}")
    schema().validate(root)


@unittest.skipUnless(bundle_available(), f"TMDD bundle not present at {BUNDLE}")
class TestTheHarnessItself(unittest.TestCase):
    def test_a_known_good_request_validates(self):
        assert_conforms(KNOWN_GOOD_DMS_INVENTORY_REQUEST, "deviceInformationRequestMsg")

    def test_the_default_xmlns_form_is_rejected(self):
        import xmlschema

        with self.assertRaises(xmlschema.XMLSchemaValidationError) as caught:
            assert_conforms(DEFAULT_XMLNS_DMS_INVENTORY_REQUEST, "deviceInformationRequestMsg")
        self.assertIn("{http://www.tmdd.org/303/messages}organization-information", caught.exception.reason)

    def test_a_password_over_256_characters_is_rejected(self):
        import xmlschema

        with self.assertRaises(xmlschema.XMLSchemaValidationError) as caught:
            assert_conforms(EVENTS_REQUEST_WITH_300_CHAR_PASSWORD, "eventRequestMsg")
        validator = caught.exception.validator
        self.assertEqual(type(validator).__name__, "XsdMaxLengthFacet")
        self.assertEqual(validator.value, 256)

    def test_the_expected_element_name_is_load_bearing(self):
        with self.assertRaises(AssertionError):
            assert_conforms(KNOWN_GOOD_EVENTS_REQUEST, "deviceInformationRequestMsg")
