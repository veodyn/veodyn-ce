import json
from unittest import TestCase
from unittest.mock import patch

from redash.query_runner.gtfs_realtime import GtfsRealtime
from redash.query_runner.gtfs_realtime_entities import parse_vehicle_message
from redash.query_runner.gtfs_realtime_resources import EMPTY_COLUMNS
from tests.query_runner.gtfs_realtime_fixtures import (
    build_feed_message,
    build_stop_time_update,
    build_trip_update_entity,
    build_vehicle_entity,
    fake_response,
    fake_ws,
)

HTTP_CONFIG = {
    "feed_url": "https://feed.example.org/vp",
    "trip_updates_url": "https://feed.example.org/tu",
}


def run_http(resource, entities):
    feed = build_feed_message(entities)
    with patch("redash.query_runner.gtfs_realtime.requests.get") as get:
        get.return_value = fake_response(feed.SerializeToString())
        data, error = GtfsRealtime(HTTP_CONFIG).run_query(json.dumps({"resource": resource}), None)
    if error:
        raise AssertionError(error)
    return data


def rows_by(data, key):
    return {row[key]: row for row in data["rows"]}


def column_types(data):
    return {c["name"]: c["type"] for c in data["columns"]}


class TestVehiclePositionsLabel(TestCase):
    def test_label_is_returned_beside_a_different_internal_id(self):
        entity = build_vehicle_entity(entity_id="e1", vehicle_id="internal-7781", vehicle_label="4021")
        row = run_http("vehicle_positions", [entity])["rows"][0]
        self.assertEqual(row["vehicle_id"], "internal-7781")
        self.assertEqual(row["label"], "4021")

    def test_label_is_null_when_the_descriptor_carries_none(self):
        entity = build_vehicle_entity(entity_id="e1", vehicle_id="v1")
        self.assertIsNone(run_http("vehicle_positions", [entity])["rows"][0]["label"])

    def test_empty_label_is_null(self):
        entity = build_vehicle_entity(entity_id="e1", vehicle_id="v1", vehicle_label="")
        self.assertIsNone(run_http("vehicle_positions", [entity])["rows"][0]["label"])

    def test_label_without_descriptor_id_keeps_entity_id_fallback(self):
        entity = build_vehicle_entity(entity_id="e9", vehicle_label="4022")
        row = run_http("vehicle_positions", [entity])["rows"][0]
        self.assertEqual(row["vehicle_id"], "e9")
        self.assertEqual(row["label"], "4022")

    def test_label_is_a_string_column_when_the_first_vehicle_has_none(self):
        unlabelled = build_vehicle_entity(entity_id="a", vehicle_id="a", timestamp=1752940000)
        labelled = build_vehicle_entity(entity_id="b", vehicle_id="b", vehicle_label="0042", timestamp=1752940000)
        data = run_http("vehicle_positions", [unlabelled, labelled])
        self.assertEqual(column_types(data)["label"], "string")
        self.assertEqual(rows_by(data, "vehicle_id")["b"]["label"], "0042")
        self.assertIsNone(rows_by(data, "vehicle_id")["a"]["label"])

    def test_label_is_appended_after_the_existing_columns(self):
        entity = build_vehicle_entity(entity_id="e1", vehicle_id="v1", vehicle_label="4021")
        names = [c["name"] for c in run_http("vehicle_positions", [entity])["columns"]]
        self.assertEqual(names[-1], "label")
        self.assertEqual(list(EMPTY_COLUMNS["vehicle_positions"])[-1], "label")

    def test_websocket_message_label_is_returned(self):
        message = {
            "id": "v1",
            "vehicle": {
                "vehicle": {"id": "internal-1", "label": "4023"},
                "position": {"latitude": 1.0, "longitude": 2.0},
                "timestamp": 1752940000,
            },
        }
        runner = GtfsRealtime({"feed_url": "wss://feed.example.org/ws"})
        with patch("redash.query_runner.gtfs_realtime.ws_connect", return_value=fake_ws([json.dumps(message)])):
            data, error = runner.run_query('{"resource": "vehicle_positions", "params": {"sample_seconds": 1}}', None)
        self.assertIsNone(error)
        self.assertEqual(data["rows"][0]["label"], "4023")

    def test_websocket_message_without_descriptor_has_null_label(self):
        message = {"id": "v1", "vehicle": {"position": {"latitude": 1.0, "longitude": 2.0}}}
        self.assertIsNone(parse_vehicle_message(message, {})["label"])

    def test_doc_returns_lists_label(self):
        schema = GtfsRealtime(HTTP_CONFIG).get_schema()
        returns = next(e["columns"] for e in schema if e["name"] == "1. vehicle_positions > returns")
        self.assertTrue(any(entry.startswith("label") for entry in returns))


class TestTripUpdatesLabel(TestCase):
    def test_label_is_returned_from_the_trip_update_vehicle_descriptor(self):
        entity = build_trip_update_entity(
            entity_id="t1",
            trip_id="trip-1",
            vehicle_id="internal-7781",
            vehicle_label="4021",
            stop_time_updates=[build_stop_time_update(stop_id="s1", arrival_delay=0)],
        )
        row = run_http("trip_updates", [entity])["rows"][0]
        self.assertEqual(row["vehicle_id"], "internal-7781")
        self.assertEqual(row["label"], "4021")

    def test_label_is_null_without_a_vehicle_descriptor(self):
        entity = build_trip_update_entity(
            entity_id="t1",
            trip_id="trip-1",
            stop_time_updates=[build_stop_time_update(stop_id="s1", arrival_delay=0)],
        )
        row = run_http("trip_updates", [entity])["rows"][0]
        self.assertEqual(row["vehicle_id"], "")
        self.assertIsNone(row["label"])

    def test_label_is_a_string_column_and_comes_last(self):
        entity = build_trip_update_entity(
            entity_id="t1",
            trip_id="trip-1",
            stop_time_updates=[build_stop_time_update(stop_id="s1", arrival_delay=0)],
        )
        data = run_http("trip_updates", [entity])
        self.assertEqual(column_types(data)["label"], "string")
        self.assertEqual(data["columns"][-1]["name"], "label")
        self.assertEqual(list(EMPTY_COLUMNS["trip_updates"])[-1], "label")

    def test_doc_returns_lists_label(self):
        schema = GtfsRealtime(HTTP_CONFIG).get_schema()
        returns = next(e["columns"] for e in schema if e["name"] == "2. trip_updates > returns")
        self.assertTrue(any(entry.startswith("label") for entry in returns))
