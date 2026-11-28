import unittest

from redash.query_runner import (
    TYPE_BOOLEAN,
    TYPE_DATETIME,
    TYPE_FLOAT,
    TYPE_INTEGER,
    TYPE_STRING,
)
from redash.query_runner.tmdd_rows import RESOURCE_COLUMN_TYPES, RESOURCE_COLUMNS

EXPECTED_COLUMNS = {
    "dms_inventory": [
        "device_id",
        "device_name",
        "device_type",
        "roadway",
        "direction",
        "latitude",
        "longitude",
        "latitude_raw",
        "longitude_raw",
    ],
    "dms_status": ["device_id", "oper_status", "current_message", "beacon_on", "last_update"],
    "events": [
        "event_id",
        "event_type",
        "event_type_code",
        "severity",
        "status",
        "description",
        "descriptions",
        "locations",
        "update_times",
        "roadway",
        "direction",
        "latitude",
        "longitude",
        "latitude_raw",
        "longitude_raw",
        "start_time",
        "update_time",
    ],
}

EXPECTED_COLUMN_TYPES = {
    "dms_inventory": {
        "device_id": TYPE_STRING,
        "device_name": TYPE_STRING,
        "device_type": TYPE_STRING,
        "roadway": TYPE_STRING,
        "direction": TYPE_STRING,
        "latitude": TYPE_FLOAT,
        "longitude": TYPE_FLOAT,
        "latitude_raw": TYPE_INTEGER,
        "longitude_raw": TYPE_INTEGER,
    },
    "dms_status": {
        "device_id": TYPE_STRING,
        "oper_status": TYPE_STRING,
        "current_message": TYPE_STRING,
        "beacon_on": TYPE_BOOLEAN,
        "last_update": TYPE_DATETIME,
    },
    "events": {
        "event_id": TYPE_STRING,
        "event_type": TYPE_STRING,
        "event_type_code": TYPE_STRING,
        "severity": TYPE_STRING,
        "status": TYPE_STRING,
        "description": TYPE_STRING,
        "descriptions": TYPE_STRING,
        "locations": TYPE_STRING,
        "update_times": TYPE_STRING,
        "roadway": TYPE_STRING,
        "direction": TYPE_STRING,
        "latitude": TYPE_FLOAT,
        "longitude": TYPE_FLOAT,
        "latitude_raw": TYPE_INTEGER,
        "longitude_raw": TYPE_INTEGER,
        "start_time": TYPE_DATETIME,
        "update_time": TYPE_DATETIME,
    },
}


class TestTheDeclaredColumnContract(unittest.TestCase):
    def test_the_declared_columns_match_this_literal_list(self):
        for resource, expected in EXPECTED_COLUMNS.items():
            with self.subTest(resource=resource):
                self.assertEqual(list(RESOURCE_COLUMNS[resource]), expected)

    def test_the_declared_column_types_match_this_literal_map(self):
        self.assertEqual(RESOURCE_COLUMN_TYPES, EXPECTED_COLUMN_TYPES)

    def test_the_two_tables_cover_exactly_the_same_columns(self):
        for resource, expected in EXPECTED_COLUMNS.items():
            with self.subTest(resource=resource):
                self.assertEqual(set(RESOURCE_COLUMN_TYPES[resource]), set(expected))

    def test_the_json_and_timestamp_columns_are_typed_the_way_the_module_says(self):
        types = EXPECTED_COLUMN_TYPES["events"]
        for column in ("descriptions", "locations", "update_times"):
            with self.subTest(column=column):
                self.assertEqual(types[column], TYPE_STRING)
        self.assertEqual(types["update_time"], TYPE_DATETIME)
