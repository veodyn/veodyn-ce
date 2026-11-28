from __future__ import annotations

from typing import Any, cast

import pytest
from gtfs_rt_validator.report.manifest import rule as manifest_rule
from gtfs_rt_validator.report.modern import build_report
from gtfs_rt_validator.report.occurrence import NoticeContainer, Occurrence
from gtfs_rt_validator.report.summary import RunSummary
from gtfs_rt_validator.rules.registry import Registry

from tests.fixtures import empty_prepared_feed, vehicle_position_bytes
from validator_service.validation import FeedDecodeError, _add_titles, run_validation


def _notice(report: dict[str, Any], code: str) -> dict[str, Any] | None:
    notices = cast(list[dict[str, Any]], report["notices"])
    for notice in notices:
        if notice["code"] == code:
            return notice
    return None


def test_current_message_findings_are_reported() -> None:
    feed = empty_prepared_feed()
    current = vehicle_position_bytes(entity_id="v1", trip_id="CURRENT-GHOST")

    report = run_validation(feed, current, None)

    e003 = _notice(report, "E003")
    assert e003 is not None
    assert e003["totalNotices"] == 1
    assert len(e003["sampleNotices"]) == 1
    assert "CURRENT-GHOST" in e003["sampleNotices"][0]["prefix"]


def test_previous_message_findings_are_excluded_from_the_report() -> None:
    feed = empty_prepared_feed()
    previous = vehicle_position_bytes(entity_id="v0", trip_id="PREVIOUS-GHOST")
    current = vehicle_position_bytes(entity_id="v1", trip_id="CURRENT-GHOST")

    report = run_validation(feed, current, previous)

    e003 = _notice(report, "E003")
    assert e003 is not None
    assert e003["totalNotices"] == 1, "the previous message's own E003 must not be counted"
    assert len(e003["sampleNotices"]) == 1
    assert "CURRENT-GHOST" in e003["sampleNotices"][0]["prefix"]
    assert "PREVIOUS-GHOST" not in e003["sampleNotices"][0]["prefix"]


def test_current_message_that_fails_to_decode_raises_feed_decode_error() -> None:
    feed = empty_prepared_feed()

    with pytest.raises(FeedDecodeError):
        run_validation(feed, b"\xff\xff\xff not a feed message", None)


def test_previous_that_fails_to_decode_is_treated_as_no_previous() -> None:
    feed = empty_prepared_feed()
    current = vehicle_position_bytes(entity_id="v1", trip_id="CURRENT-GHOST")

    report = run_validation(feed, current, b"\xff\xff\xff not a feed message")

    e003 = _notice(report, "E003")
    assert e003 is not None
    assert e003["totalNotices"] == 1


def test_title_is_looked_up_from_the_manifest() -> None:
    feed = empty_prepared_feed()
    current = vehicle_position_bytes(entity_id="v1", trip_id="CURRENT-GHOST")

    report = run_validation(feed, current, None)

    e003 = _notice(report, "E003")
    assert e003 is not None
    assert e003["title"] == manifest_rule("E003").title
    assert e003["title"] != ""


def test_rules_run_is_the_full_modern_registry_in_order() -> None:
    feed = empty_prepared_feed()
    current = vehicle_position_bytes(entity_id="v1", trip_id="CURRENT-GHOST")

    report = run_validation(feed, current, None)

    summary = cast(dict[str, Any], report["summary"])
    assert summary["rulesRun"] == list(Registry.modern().ids())


def test_unknown_rule_code_gets_an_empty_title_not_an_error() -> None:
    container = NoticeContainer()
    container.add(Occurrence("S999", "made up for this test"))
    summary = RunSummary(validated_at="2026-08-16T00:00:00Z", mode="modern", rules_run=("S999",))

    report: dict[str, Any] = dict(build_report(container, summary, severity_of=lambda _rule_id: "ERROR"))
    _add_titles(report)

    notices = cast(list[dict[str, Any]], report["notices"])
    assert notices[0]["code"] == "S999"
    assert notices[0]["title"] == ""


def test_rules_run_none_is_absent_from_the_summary() -> None:
    container = NoticeContainer()
    summary = RunSummary(validated_at="2026-08-16T00:00:00Z", mode="modern", rules_run=None)

    report = build_report(container, summary)

    assert "rulesRun" not in cast(dict[str, Any], report["summary"])


def test_rules_run_empty_tuple_is_present_as_an_empty_list() -> None:
    container = NoticeContainer()
    summary = RunSummary(validated_at="2026-08-16T00:00:00Z", mode="modern", rules_run=())

    report = build_report(container, summary)

    assert cast(dict[str, Any], report["summary"])["rulesRun"] == []
