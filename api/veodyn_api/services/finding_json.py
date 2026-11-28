from typing import Any

from veodyn_api.services.published_feed_validator import Finding


def findings_as_json(findings: tuple[Finding, ...]) -> list[dict[str, Any]]:
    return [
        {
            "ruleId": finding.rule_id,
            "severity": finding.severity,
            "title": finding.title,
            "locator": finding.locator,
            "occurrenceCount": finding.occurrence_count,
        }
        for finding in findings
    ]
