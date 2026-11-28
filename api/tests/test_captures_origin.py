from tests.test_captures import dataset
from veodyn_api.services.captures import build_captures


def test_a_contributed_dataset_is_not_a_capture() -> None:
    typed = dataset("restrooms", query_id=0, last="2026-08-16T00:00:00Z", origin="contributed")
    captured = dataset("q_trips_9", query_id=9, last="2026-08-16T00:00:00Z")
    captures = build_captures([typed, captured], facts={}, sources={})
    assert [capture.id for capture in captures] == ["q_trips_9"]


def test_a_dataset_with_capture_origin_is_still_a_capture() -> None:
    captures = build_captures(
        [dataset("q_trips_9", query_id=9, last="2026-08-16T00:00:00Z", origin="capture")],
        facts={},
        sources={},
    )
    assert [capture.id for capture in captures] == ["q_trips_9"]
