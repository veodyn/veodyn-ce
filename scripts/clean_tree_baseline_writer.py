import sys


def regeneration_is_refused(previous, term_count, row_count, allow_shrink):
    if previous is None:
        print("check-clean-tree: no previous baseline to compare against; writing the first one.")
        return False
    was_terms = getattr(previous, "TERM_COUNT", None)
    print(
        f"check-clean-tree: regenerating. terms {was_terms} -> {term_count}, "
        f"rows {len(previous.BASELINE)} -> {row_count}, "
        f"fingerprint {previous.TERM_FINGERPRINT} -> ..."
    )
    if was_terms is None:
        print(
            "check-clean-tree: the previous baseline records no TERM_COUNT, so the size of the "
            "harvest it was written from is unknown and cannot be compared. Writing; the NEXT "
            "regeneration is comparable."
        )
        return False
    if term_count >= was_terms:
        return False
    if allow_shrink:
        print(
            f"check-clean-tree: the harvested term list SHRANK, {was_terms} to {term_count}. "
            "Accepted because --accept-fewer-terms was passed. Say in the commit message which "
            "source lost terms and why."
        )
        return False
    print(
        f"check-clean-tree: REFUSING to write. The harvested term list shrank from {was_terms} "
        f"to {term_count}, so this baseline would be written from a smaller vocabulary than the "
        "one it replaces, and every later run would trust the new fingerprint. Open the sources "
        "in IDENTITY_TERM_SOURCES and confirm the loss is deliberate rather than a parse that "
        "broke. If it is deliberate, re-run with --accept-fewer-terms.",
        file=sys.stderr,
    )
    return True


def write_baseline(path, counts, per_term, load_bearing, fingerprint, term_count):
    rows = sorted(
        (rel, count, tuple(sorted(per_term.get(rel, {}).items())))
        for rel, count in counts.items()
        if rel not in load_bearing
    )
    header = '"""Generated ratchet for scripts/check-clean-tree.py. Do not hand-edit.\n\n\
Regenerate with `python3 scripts/check-clean-tree.py --write-baseline`, and say in the\n\
commit message why a number moved. A row is (path, total, ((term index, occurrences),\n\
...)). Paths, counts and INDICES only: no identity term appears here, by the same rule\n\
that governs scripts/clean_tree_identity_manifest.py. An index resolves against the\n\
harvest sources that manifest declares, and TERM_FINGERPRINT below fails the run if\n\
those sources changed, so an index cannot come to mean a different term.\n\n\
The per-term column is what catches a swap: on totals alone, dropping one occurrence\n\
of a term a file already carried while adding a different term elsewhere in it nets\n\
zero.\n\n\
A row is the recorded size of an open decision, grouped by OPEN_DECISION_BUCKETS in\n\
clean_tree_identity_buckets.py. Growth fails and reaching zero fails, for the buckets\n\
declared CLOSED as much as for the open ones.\n\n\
TERM_COUNT is how many terms the harvest yielded when this file was written. The next\n\
--write-baseline compares against it and refuses a shrinking term list.\n"""\n'
    body = [
        header,
        f'\nTERM_FINGERPRINT = "{fingerprint}"\n',
        f"TERM_COUNT = {term_count}\n",
        "\nBASELINE = (\n",
    ]
    body += [f'    ("{rel}", {count}, {terms!r}),\n' for rel, count, terms in rows]
    body.append(")\n")
    path.write_text("".join(body), encoding="utf-8")
    print(f"check-clean-tree: wrote {len(rows)} baseline row(s) to {path}")
    return len(rows)
