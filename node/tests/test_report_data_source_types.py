import importlib.util
import os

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


def test_main_exit_code_matches_offending_types_being_empty_or_not():
    blocking_reasons = report_data_source_types.build_blocking_reasons()

    clean_counts = [("riits_api", 3), ("pg", 10)]
    assert report_data_source_types.offending_types(clean_counts, blocking_reasons) == []

    dirty_counts = [("riits_api", 3), ("riits_nextbus", 1)]
    assert report_data_source_types.offending_types(dirty_counts, blocking_reasons) == ["riits_nextbus"]
