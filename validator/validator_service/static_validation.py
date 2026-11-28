from __future__ import annotations

import time
from datetime import date, datetime
from pathlib import Path
from typing import Any

from gtfs_validator.notices import NoticeContainer
from gtfs_validator.pipeline import run_validation
from gtfs_validator.report import build_report, build_system_errors
from gtfs_validator.summary import Register, RunConfig, build_summary
from gtfs_validator.version import VERSION

_UNKNOWN_COUNTRY = "ZZ"


def validate_static_archive(archive_path: Path, *, gtfs_input: str) -> dict[str, Any]:
    notices = NoticeContainer()
    system_errors = NoticeContainer()
    validation_date = date.today()
    register = Register.new()
    started = time.monotonic()

    facts, opened = run_validation(
        archive_path,
        notices,
        system_errors,
        validation_date=validation_date,
        register=register,
    )
    register.register("validate")

    config = RunConfig(
        validator_version=VERSION,
        validated_at=datetime.now().astimezone().isoformat(timespec="seconds"),
        gtfs_input=gtfs_input,
        threads=1,
        output_directory=None,
        system_errors_report_name=None,
        validation_report_name=None,
        html_report_name=None,
        country_code=_UNKNOWN_COUNTRY,
        date_for_validation=validation_date,
    )
    validation_time_seconds = time.monotonic() - started if opened else None
    report = {
        "summary": build_summary(config, facts, validation_time_seconds, register),
        **build_report(notices),
    }
    return {"report": report, "systemErrors": build_system_errors(system_errors)}
