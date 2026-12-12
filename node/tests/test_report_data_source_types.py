import contextlib
import importlib.util
import io
import os

from tests import BaseTestCase

_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_SCRIPT_PATH = os.path.join(_REPO_ROOT, "bin", "report_data_source_types.py")

_spec = importlib.util.spec_from_file_location("report_data_source_types", _SCRIPT_PATH)
report_data_source_types = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(report_data_source_types)


def test_pack_provided_type_is_reported_but_does_not_block():
    counts = [("riits_api", 3)]
    blocking_reasons = report_data_source_types.build_blocking_reasons()

    assert "riits_api" not in report_data_source_types.offending_types(counts, blocking_reasons), (
        "a pack-provided type must not gate the deploy"
    )

    lines = report_data_source_types.format_report_lines(counts, blocking_reasons)
    assert any("riits_api" in line and "needs pack" in line for line in lines), (
        "a pack-provided type must still be named in the report, not silently dropped"
    )


def test_retired_type_blocks_the_deploy():
    counts = [("riits_nextbus", 1)]
    blocking_reasons = report_data_source_types.build_blocking_reasons()

    offending = report_data_source_types.offending_types(counts, blocking_reasons)
    assert "riits_nextbus" in offending, "a retired type must still block the deploy"

    lines = report_data_source_types.format_report_lines(counts, blocking_reasons)
    assert any("riits_nextbus" in line and "BLOCKS DEPLOY" in line for line in lines)


def test_needs_manual_migration_type_blocks_the_deploy(monkeypatch):
    monkeypatch.setattr(report_data_source_types, "NEEDS_MANUAL_MIGRATION", {"some_lossy_type": "a reason"})

    counts = [("some_lossy_type", 1)]
    blocking_reasons = report_data_source_types.build_blocking_reasons()

    assert "some_lossy_type" in report_data_source_types.offending_types(counts, blocking_reasons)

    lines = report_data_source_types.format_report_lines(counts, blocking_reasons)
    assert any("some_lossy_type" in line and "BLOCKS DEPLOY" in line for line in lines)


def test_the_two_moved_types_no_longer_gate():
    counts = [("riits_gtfsrt", 1), ("riits_geojson", 1)]
    blocking_reasons = report_data_source_types.build_blocking_reasons()

    assert report_data_source_types.offending_types(counts, blocking_reasons) == []

    lines = report_data_source_types.format_report_lines(counts, blocking_reasons)
    for type_name in ("riits_gtfsrt", "riits_geojson"):
        assert any(type_name in line and "needs pack" in line for line in lines), (
            f"{type_name} must still be named in the report so an operator without the pack sees it"
        )


def _run_main():
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = report_data_source_types.main()
    return code, out.getvalue()


class TestMain(BaseTestCase):
    def test_main_returns_zero_and_reports_counts_when_no_type_blocks(self):
        self.factory.create_data_source(type="pg")
        self.factory.create_data_source(type="riits_api")

        code, output = _run_main()

        self.assertEqual(code, 0)
        self.assertRegex(output, r"(?m)^\s*\d+  pg$")
        self.assertRegex(output, r"(?m)^\s*\d+  riits_api  -> needs pack: ")
        self.assertNotIn("BLOCKS DEPLOY", output)

    def test_main_returns_one_and_names_the_blocking_rows(self):
        retired = self.factory.create_data_source(type="riits_nextbus")
        self.factory.create_data_source(type="pg")

        code, output = _run_main()

        self.assertEqual(code, 1)
        self.assertIn("riits_nextbus  -> BLOCKS DEPLOY: RETIRED", output)
        self.assertIn("The following types must be resolved by an operator", output)
        self.assertIn(f"  riits_nextbus: 1 row(s), id(s) {retired.id}", output)
