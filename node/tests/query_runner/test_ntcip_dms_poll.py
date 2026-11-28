import asyncio
import json
import time
from unittest import TestCase
from unittest.mock import patch

from redash.query_runner import ntcip_dms_poll
from redash.query_runner.ntcip_dms_rows import RESOURCE_COLUMN_TYPES, RESOURCE_COLUMNS
from tests.query_runner.ntcip_dms_poll_fixtures import (
    DEVICE_A,
    DEVICE_B,
    FakeClock,
    healthy_response,
    make_runner,
    pdu_error_response,
    stub_sync_get,
    timeout_response,
)


class TestNoHealthyRows(TestCase):
    def test_all_devices_error_returns_none_and_error(self):
        runner = make_runner([DEVICE_A, DEVICE_B])
        responses = {DEVICE_A["host"]: timeout_response(), DEVICE_B["host"]: timeout_response()}
        with patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(data)
        self.assertIsNotNone(error)
        self.assertIn("dms_identity", error)

    def test_all_devices_skipped_returns_none_and_error(self):
        runner = make_runner([DEVICE_A, DEVICE_B], request_timeout=0)

        def _unexpected(*args, **kwargs):
            raise AssertionError("a skipped device must not reach the transport")

        with patch.object(ntcip_dms_poll, "_sync_get", _unexpected):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(data)
        self.assertIsNotNone(error)

    def test_mixed_error_and_skipped_returns_none_and_error(self):
        clock = FakeClock()
        runner = make_runner([DEVICE_A, DEVICE_B], request_timeout=1)

        def _device_a():
            clock.advance(2)
            return timeout_response()

        responses = {DEVICE_A["host"]: _device_a}
        with (
            patch.object(ntcip_dms_poll.time, "monotonic", clock),
            patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)),
        ):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(data)
        self.assertIsNotNone(error)


class TestHealthyPolling(TestCase):
    def test_one_healthy_device_returns_a_table(self):
        runner = make_runner([DEVICE_A])
        responses = {DEVICE_A["host"]: healthy_response()}
        with patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(error)
        self.assertEqual(len(data["rows"]), 1)
        row = data["rows"][0]
        self.assertEqual(row["poll_status"], "healthy")
        self.assertEqual(row["sign_type"], "cms")
        self.assertIsNone(row["error"])

    def test_one_device_times_out_while_another_succeeds(self):
        runner = make_runner([DEVICE_A, DEVICE_B])
        responses = {
            DEVICE_A["host"]: timeout_response(),
            DEVICE_B["host"]: healthy_response(),
        }
        with patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(error)
        by_device = {row["device"]: row for row in data["rows"]}
        self.assertEqual(by_device["Sign A"]["poll_status"], "error")
        self.assertIsNotNone(by_device["Sign A"]["error"])
        self.assertEqual(by_device["Sign B"]["poll_status"], "healthy")

    def test_first_device_errors_but_full_column_set_survives(self):
        runner = make_runner([DEVICE_A, DEVICE_B])
        responses = {
            DEVICE_A["host"]: timeout_response(),
            DEVICE_B["host"]: healthy_response(),
        }
        with patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(error)
        column_names = {col["name"] for col in data["columns"]}
        self.assertEqual(column_names, set(RESOURCE_COLUMNS["dms_identity"]))
        for row in data["rows"]:
            self.assertEqual(set(row.keys()), set(RESOURCE_COLUMNS["dms_identity"]))

        column_types = {col["name"]: col["type"] for col in data["columns"]}
        self.assertEqual(column_types, RESOURCE_COLUMN_TYPES["dms_identity"])
        self.assertEqual(column_types["height_mm"], "integer")
        self.assertEqual(column_types["sign_type"], "string")

    def test_deadline_expiring_skips_a_later_device(self):
        clock = FakeClock()
        runner = make_runner([DEVICE_A, DEVICE_B], request_timeout=5)

        def _device_a():
            clock.advance(6)
            return healthy_response()

        responses = {DEVICE_A["host"]: _device_a}
        with (
            patch.object(ntcip_dms_poll.time, "monotonic", clock),
            patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)),
        ):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(error)
        by_device = {row["device"]: row for row in data["rows"]}
        self.assertEqual(by_device["Sign A"]["poll_status"], "healthy")
        self.assertEqual(by_device["Sign B"]["poll_status"], "skipped")
        self.assertIsNone(by_device["Sign B"]["error"])

    def test_per_device_timeout_is_bounded_by_remaining_budget(self):
        clock = FakeClock()
        runner = make_runner([DEVICE_A, DEVICE_B], request_timeout=5, per_device_timeout=10)
        seen_timeouts = {}

        def _device_a():
            clock.advance(4)
            return healthy_response()

        def _stub(host, port, oids, community, mp_model, timeout):
            if host == DEVICE_A["host"]:
                return _device_a()
            seen_timeouts[host] = timeout
            return healthy_response()

        with (
            patch.object(ntcip_dms_poll.time, "monotonic", clock),
            patch.object(ntcip_dms_poll, "_sync_get", _stub),
        ):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(error)
        self.assertLessEqual(seen_timeouts[DEVICE_B["host"]], 1.0)
        self.assertGreater(seen_timeouts[DEVICE_B["host"]], 0)


class TestV1NoSuchNameSemantics(TestCase):
    def test_pdu_level_error_is_a_device_error_not_a_partial_decode(self):
        runner = make_runner([DEVICE_A, DEVICE_B], snmp_version="1")
        responses = {
            DEVICE_A["host"]: pdu_error_response(error_index=2),
            DEVICE_B["host"]: healthy_response(),
        }
        with patch.object(ntcip_dms_poll, "_sync_get", stub_sync_get(responses)):
            data, error = runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertIsNone(error)
        by_device = {row["device"]: row for row in data["rows"]}
        self.assertEqual(by_device["Sign A"]["poll_status"], "error")
        for field in ("sys_name", "sign_type", "height_mm"):
            self.assertIsNone(by_device["Sign A"][field])
        self.assertIn("2", by_device["Sign A"]["error"])

    def test_v1_uses_mp_model_zero(self):
        seen_mp_models = []
        runner = make_runner([DEVICE_A], snmp_version="1")

        def _stub(host, port, oids, community, mp_model, timeout):
            seen_mp_models.append(mp_model)
            return healthy_response()

        with patch.object(ntcip_dms_poll, "_sync_get", _stub):
            runner.run_query(json.dumps({"resource": "dms_identity"}), None)

        self.assertEqual(seen_mp_models, [0])


class TestHangingTargetCreationIsBounded(TestCase):
    def test_hanging_target_creation_produces_an_error_row_within_the_bound(self):
        async def _hang(*args, **kwargs):
            await asyncio.sleep(100)

        start = time.monotonic()
        with patch.object(ntcip_dms_poll.hlapi.UdpTransportTarget, "create", _hang):
            values, error = ntcip_dms_poll._poll_device(DEVICE_A, "dms_identity", "public", 1, 0.2)
        elapsed = time.monotonic() - start

        self.assertIsNone(values)
        self.assertIsNotNone(error)
        self.assertLess(elapsed, 2.0)


class TestRetriesAreZero(TestCase):
    def test_udp_transport_target_is_built_with_retries_zero(self):
        import inspect

        source = inspect.getsource(ntcip_dms_poll._get_cmd_async)
        self.assertIn("retries=RETRIES", source)
        self.assertEqual(ntcip_dms_poll.RETRIES, 0)
