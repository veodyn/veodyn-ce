from __future__ import annotations

import importlib.util
import pathlib
import sys
from types import ModuleType

HERE = pathlib.Path(__file__).resolve().parent
API = HERE.parent.parent / "api"
sys.path.insert(0, str(API))

import httpx  # noqa: E402
from veodyn_api.services.published_feed_validator import (  # type: ignore[import-not-found]  # noqa: E402
    ValidatorUnavailable,
    validate_feed,
)

ARCHIVE = "http://127.0.0.1:8731/mini-gtfs.zip"
SERVICE = "http://127.0.0.1:8732"


def _fixtures() -> ModuleType:
    spec = importlib.util.spec_from_file_location("vsfixtures", HERE.parent / "tests" / "fixtures.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> int:
    fixtures = _fixtures()
    message = fixtures.vehicle_position_bytes(entity_id="v1", trip_id="GHOST")

    with httpx.Client() as client:
        outcome = validate_feed(client, SERVICE, message, ARCHIVE, None)

    print(f"findings: {len(outcome.findings)}")
    for finding in outcome.findings:
        print(
            f"  {finding.rule_id} | {finding.severity} | count={finding.occurrence_count} "
            f"| title={finding.title!r} | locator={finding.locator!r}"
        )
    print(f"rules reported as run: {len(outcome.enabled_rules)}")
    print(f"has_error: {outcome.has_error}")

    assert outcome.enabled_rules, "the client accepted a verdict carrying no rule inventory"
    assert len(outcome.enabled_rules) > 50, "the modern registry should be large; got a suspiciously short one"
    assert any(f.rule_id == "E003" for f in outcome.findings), "expected E003 for a trip_id absent from the archive"
    assert all(f.occurrence_count >= 1 for f in outcome.findings), "a finding reported zero occurrences"
    titled = [f for f in outcome.findings if f.rule_id[0] in "EW"]
    assert titled and all(f.title for f in titled), "an E/W rule arrived with no title, so enrichment did not happen"

    with httpx.Client() as client:
        try:
            validate_feed(client, SERVICE, message, "http://127.0.0.1:8731/does-not-exist.zip", None)
        except ValidatorUnavailable as exc:
            print(f"\nunfetchable archive -> {type(exc).__name__}: {str(exc)[:80]}")
        else:
            raise AssertionError("an unfetchable archive produced a verdict")

    print("\nOK: real client, real service, real package, over real HTTP.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
