import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from redash.query_runner.legacy_types import (  # noqa: E402
    NEEDS_MANUAL_MIGRATION,
    PACK_PROVIDED_TYPES,
    RETIRED_TYPES,
    TYPE_RENAMES,
)


def build_blocking_reasons():
    blocking_reasons = {type_name: "RETIRED, no replacement, decide before migrating" for type_name in RETIRED_TYPES}
    blocking_reasons.update(NEEDS_MANUAL_MIGRATION)
    return blocking_reasons


def offending_types(counts, blocking_reasons):
    return sorted(set(blocking_reasons) & {type_name for type_name, _ in counts})


def format_report_lines(counts, blocking_reasons):
    lines = []
    for type_name, count in counts:
        flag = ""
        if type_name in TYPE_RENAMES:
            flag = f"  -> renamed to {TYPE_RENAMES[type_name]}"
        elif type_name in blocking_reasons:
            flag = f"  -> BLOCKS DEPLOY: {blocking_reasons[type_name]}"
        elif type_name in PACK_PROVIDED_TYPES:
            flag = f"  -> needs pack: {PACK_PROVIDED_TYPES[type_name]}"
        lines.append(f"{count:>6}  {type_name}{flag}")
    return lines


def main():
    from redash import models

    blocking_reasons = build_blocking_reasons()

    counts = (
        models.db.session.query(models.DataSource.type, models.db.func.count(models.DataSource.id))
        .group_by(models.DataSource.type)
        .order_by(models.DataSource.type)
        .all()
    )
    for line in format_report_lines(counts, blocking_reasons):
        print(line)

    offending = offending_types(counts, blocking_reasons)
    if not offending:
        return 0

    print()
    print("The following types must be resolved by an operator before this release can deploy:")
    for type_name in offending:
        rows = (
            models.db.session.query(models.DataSource.id, models.DataSource.name)
            .filter(models.DataSource.type == type_name)
            .order_by(models.DataSource.id)
            .all()
        )
        ids = ", ".join(str(row.id) for row in rows)
        print(f"  {type_name}: {len(rows)} row(s), id(s) {ids}")
        print(f"    {blocking_reasons[type_name]}")
    return 1


if __name__ == "__main__":
    from redash import create_app

    app = create_app()
    with app.app_context():
        sys.exit(main())
