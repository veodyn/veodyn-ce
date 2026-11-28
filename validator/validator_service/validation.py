from __future__ import annotations

from typing import Any, cast

from gtfs_rt_validator.api import Inputs, Mode, PreparedFeed, Request, validate
from gtfs_rt_validator.report.manifest import rule as manifest_rule
from gtfs_rt_validator.report.modern import build_report
from gtfs_rt_validator.report.occurrence import NoticeContainer
from gtfs_rt_validator.runner import MessageResult, Source, url_cycle

_PREVIOUS = "previous"
_CURRENT = "current"


class FeedDecodeError(Exception):
    pass


def run_validation(
    prepared: PreparedFeed,
    feed_bytes: bytes,
    previous_bytes: bytes | None,
) -> dict[str, Any]:
    cycles: list[tuple[Source, ...]] = []
    if previous_bytes is not None:
        cycles.append(url_cycle(_PREVIOUS, lambda: previous_bytes))
    cycles.append(url_cycle(_CURRENT, lambda: feed_bytes))
    inputs = Inputs(cycles=tuple(cycles), directory_replay=False)
    request = Request(mode=Mode.MODERN, gtfs=prepared, inputs=inputs)

    message_results: list[MessageResult] = []
    result = validate(request, sink=message_results.append)

    notices = _current_notices(message_results)
    report = cast(dict[str, Any], build_report(notices, result.summary()))
    _add_titles(report)
    return report


def _current_notices(message_results: list[MessageResult]) -> NoticeContainer:
    for message_result in message_results:
        if message_result.source.name == _CURRENT:
            return message_result.notices
    raise FeedDecodeError("feed could not be decoded as a GTFS-Realtime FeedMessage")


def _add_titles(report: dict[str, Any]) -> None:
    notices = cast(list[dict[str, Any]], report["notices"])
    for notice in notices:
        code = cast(str, notice["code"])
        try:
            notice["title"] = manifest_rule(code).title
        except KeyError:
            notice["title"] = ""
