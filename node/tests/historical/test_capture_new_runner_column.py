from unittest.mock import MagicMock, patch

from redash import settings
from redash.historical import shape_cache
from redash.historical.tasks import _capture_query_result
from redash.query_runner.gtfs_realtime import GtfsRealtime
from redash.utils.configuration import ConfigurationContainer
from tests import BaseTestCase
from tests.query_runner.gtfs_realtime_fixtures import (
    build_feed_message,
    build_vehicle_entity,
    fake_response,
)

TABLE = "historical.q_query_1"

COLUMNS_BEFORE_LABEL = {
    "vehicle_id": "Nullable(String)",
    "trip_id": "Nullable(String)",
    "latitude": "Nullable(Float64)",
    "longitude": "Nullable(Float64)",
    "bearing": "Nullable(Float64)",
    "speed": "Nullable(Float64)",
    "direction_id": "Nullable(Int64)",
    "timestamp": "Nullable(String)",
    "route_id": "Nullable(String)",
    "line": "Nullable(String)",
}


def vehicle(entity_id, label=None):
    return build_vehicle_entity(
        entity_id=entity_id,
        vehicle_id=entity_id,
        vehicle_label=label,
        bearing=90.0,
        speed=5.0,
        route_id="10",
        direction_id=0,
        trip_id=f"trip-{entity_id}",
        timestamp=1752940000,
    )


def runner_result(entities):
    feed = build_feed_message(entities)
    with patch("redash.query_runner.gtfs_realtime.requests.get") as get:
        get.return_value = fake_response(feed.SerializeToString())
        data, error = GtfsRealtime({"feed_url": "https://feed.example.org/vp"}).run_query(
            '{"resource": "vehicle_positions"}', None
        )
    assert error is None, error
    return data


def table_made_before_label():
    client = MagicMock()
    client.database = "historical"
    client.get_columns.return_value = dict(COLUMNS_BEFORE_LABEL)
    client.query_json.return_value = {"data": [{"table_name": TABLE}]}
    return client


class TestExistingCaptureTableGainsRunnerColumn(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.data_source = self.factory.create_data_source(
            options=ConfigurationContainer.from_json('{"enable_historical_capture": true}')
        )
        self.query = self.factory.create_query(data_source=self.data_source)
        shape_cache.set_cached_shape(TABLE, frozenset(COLUMNS_BEFORE_LABEL))

    def capture(self, entities):
        query_result = self.factory.create_query_result(data_source=self.data_source, data=runner_result(entities))
        client = table_made_before_label()
        with patch.object(settings, "HISTORICAL_CLICKHOUSE_URL", "http://clickhouse:8123"):
            _capture_query_result(query_result.id, self.data_source.id, self.query.id, client=client)
        return client

    def ddl_on_capture_table(self, client):
        return [
            c.args[0] for c in client.execute.call_args_list if f"{TABLE} " in c.args[0] or f"{TABLE}\n" in c.args[0]
        ]

    def inserted_rows(self, client):
        table_name, rows = client.insert_jsoneachrow.call_args.args
        self.assertEqual(table_name, TABLE)
        return {row["vehicle_id"]: row for row in rows}

    def test_label_is_added_as_a_string_column_and_inserted(self):
        client = self.capture([vehicle("a", label="4021")])

        self.assertEqual(
            self.ddl_on_capture_table(client),
            [f"ALTER TABLE {TABLE} ADD COLUMN IF NOT EXISTS `label` Nullable(String)"],
        )
        self.assertEqual(self.inserted_rows(client)["a"]["label"], "4021")
        self.assertEqual(shape_cache.get_cached_shape(TABLE), frozenset(COLUMNS_BEFORE_LABEL) | {"label"})

    def test_label_is_added_as_a_string_column_when_the_first_row_has_none(self):
        client = self.capture([vehicle("a"), vehicle("b", label="0042")])

        self.assertEqual(
            self.ddl_on_capture_table(client),
            [f"ALTER TABLE {TABLE} ADD COLUMN IF NOT EXISTS `label` Nullable(String)"],
        )
        rows = self.inserted_rows(client)
        self.assertIsNone(rows["a"]["label"])
        self.assertEqual(rows["b"]["label"], "0042")
