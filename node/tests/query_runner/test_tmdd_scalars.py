import unittest

from redash.query_runner.tmdd_decode import TMDDResponseError, decode
from tests.query_runner.tmdd_fixtures import (
    BLANK_CURRENT_MESSAGE,
    ONE_DEVICE_AT_KNOWN_COORDS,
    OPER_STATUS_AS_INTEGER,
    OPER_STATUS_AS_STRING,
    PADDED_MESSAGE_AND_PADDED_DEVICE_ID,
    WITH_LAST_COMM_TIME,
)
from tests.query_runner.tmdd_malformed_fixtures import (
    DEVICE_AT_IMPOSSIBLE_LATITUDE,
    DEVICE_AT_IMPOSSIBLE_LONGITUDE,
    DEVICE_ONE_PAST_THE_LATITUDE_BOUND,
    DEVICE_ONE_PAST_THE_LONGITUDE_BOUND,
    NO_CURRENT_MESSAGE_ELEMENT,
)


class TestEnumeratedValues(unittest.TestCase):
    def test_an_integer_enum_value_arrives_verbatim_and_is_not_translated(self):
        self.assertEqual(decode("dms_status", OPER_STATUS_AS_INTEGER)[0]["oper_status"], "3")

    def test_a_string_enum_value_arrives_verbatim(self):
        self.assertEqual(decode("dms_status", OPER_STATUS_AS_STRING)[0]["oper_status"], "out of service")

    def test_no_raw_sibling_is_invented_for_an_enumerated_column(self):
        self.assertNotIn("oper_status_raw", decode("dms_status", OPER_STATUS_AS_INTEGER)[0])


class TestTransformedValues(unittest.TestCase):
    def test_coordinates_are_converted_and_the_raw_value_kept(self):
        record = decode("dms_inventory", ONE_DEVICE_AT_KNOWN_COORDS)[0]
        self.assertEqual(record["latitude_raw"], 47606200)
        self.assertAlmostEqual(record["latitude"], 47.6062, places=6)
        self.assertEqual(record["longitude_raw"], -122332100)
        self.assertAlmostEqual(record["longitude"], -122.3321, places=6)

    def test_the_current_message_is_returned_exactly_as_the_center_sent_it(self):
        record = decode("dms_status", PADDED_MESSAGE_AND_PADDED_DEVICE_ID)[0]
        self.assertEqual(record["current_message"], "  [jl3]  KEEP RIGHT  ")

    def test_the_other_scalar_columns_still_lose_their_padding(self):
        record = decode("dms_status", PADDED_MESSAGE_AND_PADDED_DEVICE_ID)[0]
        self.assertEqual(record["device_id"], "DMS-001")

    def test_a_blank_sign_is_an_empty_string_and_not_a_missing_value(self):
        self.assertEqual(decode("dms_status", BLANK_CURRENT_MESSAGE)[0]["current_message"], "")

    def test_an_absent_current_message_element_is_still_none(self):
        self.assertIsNone(decode("dms_status", NO_CURRENT_MESSAGE_ELEMENT)[0]["current_message"])

    def test_a_composite_date_time_zone_becomes_an_iso_string(self):
        self.assertEqual(decode("dms_status", WITH_LAST_COMM_TIME)[0]["last_update"], "2026-08-07T15:30:00+00:00")

    def test_the_beacon_digit_becomes_a_boolean(self):
        self.assertIs(decode("dms_status", WITH_LAST_COMM_TIME)[0]["beacon_on"], True)


class TestCoordinateBounds(unittest.TestCase):
    def test_a_latitude_outside_the_declared_range_is_refused(self):
        with self.assertRaises(TMDDResponseError) as caught:
            decode("dms_inventory", DEVICE_AT_IMPOSSIBLE_LATITUDE)
        self.assertIn("latitude", str(caught.exception))
        self.assertIn("999000000", str(caught.exception))

    def test_a_longitude_outside_the_declared_range_is_refused(self):
        with self.assertRaises(TMDDResponseError) as caught:
            decode("dms_inventory", DEVICE_AT_IMPOSSIBLE_LONGITUDE)
        self.assertIn("longitude", str(caught.exception))

    def test_the_two_axes_do_not_share_one_bound(self):
        for xml in (DEVICE_ONE_PAST_THE_LATITUDE_BOUND, DEVICE_ONE_PAST_THE_LONGITUDE_BOUND):
            with self.subTest(xml=xml[:0]):
                with self.assertRaises(TMDDResponseError):
                    decode("dms_inventory", xml)

    def test_an_ordinary_in_range_coordinate_is_still_accepted(self):
        record = decode("dms_inventory", ONE_DEVICE_AT_KNOWN_COORDS)[0]
        self.assertEqual(record["latitude_raw"], 47606200)

    def test_the_bound_itself_is_inside_the_range(self):
        at_the_pole = ONE_DEVICE_AT_KNOWN_COORDS.replace(
            "<latitude>47606200</latitude>", "<latitude>90000000</latitude>"
        ).replace("<longitude>-122332100</longitude>", "<longitude>-180000000</longitude>")
        record = decode("dms_inventory", at_the_pole)[0]
        self.assertEqual(record["latitude"], 90.0)
        self.assertEqual(record["longitude"], -180.0)
