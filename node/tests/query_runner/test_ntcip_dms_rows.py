from datetime import datetime
from unittest import TestCase

from redash.query_runner import TYPE_INTEGER, TYPE_STRING
from redash.query_runner.connector_tables import to_fixed_table
from redash.query_runner.ntcip_dms_rows import (
    RESOURCE_COLUMN_TYPES,
    RESOURCE_COLUMNS,
    to_typed_table,
)


class TestNtcipShaping(TestCase):
    def test_the_ntcip_shaping_is_unchanged_by_the_extraction(self):
        rows = [
            {"device": "a", "host": "10.0.0.1", "height_mm": 900, "poll_status": "healthy"},
            {"device": "b", "host": "10.0.0.2", "poll_status": "error", "error": "timed out"},
        ]
        columns, shaped = to_typed_table("dms_identity", rows)
        self.assertEqual([c["name"] for c in columns], list(RESOURCE_COLUMNS["dms_identity"]))
        self.assertEqual({c["name"]: c["type"] for c in columns}, dict(RESOURCE_COLUMN_TYPES["dms_identity"]))
        self.assertEqual(set(shaped[1]), set(RESOURCE_COLUMNS["dms_identity"]))
        self.assertIsNone(shaped[1]["height_mm"])
        self.assertEqual({c["name"]: c["type"] for c in columns}["height_mm"], TYPE_INTEGER)

    def test_a_list_cell_is_json_encoded(self):
        rows = [{"device": "a", "host": "10.0.0.1", "door_open": ["doorOpen"], "poll_status": "healthy"}]
        _columns, shaped = to_typed_table("dms_status", rows)
        self.assertEqual(shaped[0]["door_open"], '["doorOpen"]')

    def test_a_datetime_cell_is_serialized_to_iso(self):
        _cols, rows = to_fixed_table(["at"], {"at": TYPE_STRING}, [{"at": datetime(2026, 8, 7, 15, 30)}])
        self.assertEqual(rows[0]["at"], "2026-08-07T15:30:00")

    def test_to_typed_table_actually_routes_through_the_shared_helper(self):
        rows = [{"device": "a", "host": "10.0.0.1", "error": datetime(2026, 8, 7, 15, 30)}]
        _columns, shaped = to_typed_table("dms_identity", rows)
        self.assertEqual(shaped[0]["error"], "2026-08-07T15:30:00")
