from dataclasses import dataclass
from typing import Any

import httpx

VALIDATE_TIMEOUT_SECONDS = 60.0


class ValidatorUnavailable(Exception):
    pass


NON_BLOCKING_SEVERITIES = frozenset({"WARNING", "INFO"})


def normalize_severity(raw: object) -> str:
    if isinstance(raw, str):
        canonical = raw.strip().upper()
        if canonical in NON_BLOCKING_SEVERITIES:
            return canonical
    return "ERROR"


@dataclass(frozen=True)
class Finding:
    rule_id: str
    severity: str
    title: str
    locator: str
    occurrence_count: int


@dataclass(frozen=True)
class ValidationOutcome:
    findings: tuple[Finding, ...]
    enabled_rules: tuple[str, ...]

    @property
    def errors(self) -> tuple[Finding, ...]:
        return tuple(finding for finding in self.findings if finding.severity == "ERROR")

    @property
    def has_error(self) -> bool:
        return any(finding.severity == "ERROR" for finding in self.findings)


def normalize_report(notices: list[Any]) -> tuple[Finding, ...]:
    findings: list[Finding] = []
    for index, item in enumerate(notices):
        if not isinstance(item, dict):
            raise ValidatorUnavailable(f"notice {index} is a {type(item).__name__}, not an object")

        rule_id = str(item.get("code") or "").strip()
        if not rule_id:
            raise ValidatorUnavailable(f"notice {index} carries no code")

        severity = normalize_severity(item.get("severity"))
        title = str(item.get("title") or "")
        total = _total_of(item, index, rule_id)
        samples = _samples_of(item, index, rule_id)

        if not samples:
            findings.append(
                Finding(rule_id=rule_id, severity=severity, title=title, locator="", occurrence_count=total)
            )
            continue

        for sample in samples:
            if not isinstance(sample, dict):
                kind = type(sample).__name__
                raise ValidatorUnavailable(f"notice {index} ({rule_id}) has a sample that is a {kind}")
            findings.append(
                Finding(
                    rule_id=rule_id,
                    severity=severity,
                    title=title,
                    locator=str(sample.get("prefix") or ""),
                    occurrence_count=total,
                )
            )
    return tuple(findings)


def _total_of(item: dict[str, Any], index: int, rule_id: str) -> int:
    total = item.get("totalNotices")
    if not isinstance(total, int) or isinstance(total, bool) or total < 0:
        raise ValidatorUnavailable(f"notice {index} ({rule_id}) has no usable totalNotices")
    return total


def _samples_of(item: dict[str, Any], index: int, rule_id: str) -> list[Any]:
    samples = item.get("sampleNotices")
    if samples is None:
        return []
    if not isinstance(samples, list):
        kind = type(samples).__name__
        raise ValidatorUnavailable(f"notice {index} ({rule_id}) has a sampleNotices that is a {kind}")
    return samples


def _rules_run(payload: dict[str, Any]) -> tuple[str, ...]:
    summary = payload.get("summary")
    if not isinstance(summary, dict):
        raise ValidatorUnavailable(f"validator returned no summary object (summary is a {type(summary).__name__})")

    if "rulesRun" not in summary:
        raise ValidatorUnavailable(
            "validator's report does not say which rules it ran, so its verdict cannot be read as covering any"
        )

    rules = summary["rulesRun"]
    if not isinstance(rules, list):
        raise ValidatorUnavailable(f"validator reported rulesRun as a {type(rules).__name__}, not a list")
    if not rules:
        raise ValidatorUnavailable("validator ran no rules, so its verdict covers nothing")
    return tuple(str(rule) for rule in rules)


def validate_feed(
    client: httpx.Client,
    base_url: str,
    feed_bytes: bytes,
    static_gtfs_ref: str,
    previous_feed: bytes | None,
) -> ValidationOutcome:
    files: dict[str, tuple[str, bytes, str]] = {
        "feed": ("feed.pb", feed_bytes, "application/octet-stream"),
    }
    if previous_feed is not None:
        files["previous"] = ("previous.pb", previous_feed, "application/octet-stream")

    try:
        response = client.post(
            f"{base_url.rstrip('/')}/validate",
            files=files,
            data={"gtfs": static_gtfs_ref},
            timeout=VALIDATE_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise ValidatorUnavailable(f"validator did not return a verdict: {exc}") from exc

    if not isinstance(payload, dict):
        raise ValidatorUnavailable(f"validator returned a {type(payload).__name__}, not a report object")

    notices = payload.get("notices")
    if not isinstance(notices, list):
        raise ValidatorUnavailable(
            f"validator returned no notices list (notices is a {type(notices).__name__}); "
            "an absent report is not an empty one"
        )

    enabled_rules = _rules_run(payload)
    return ValidationOutcome(findings=normalize_report(notices), enabled_rules=enabled_rules)
