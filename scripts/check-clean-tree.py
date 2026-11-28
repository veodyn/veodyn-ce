#!/usr/bin/env python3
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = Path(__file__).resolve().parent
MANIFEST_MODULE_PATH = SCRIPTS_DIR / "clean_tree_identity_manifest.py"
BUCKETS_MODULE_PATH = SCRIPTS_DIR / "clean_tree_identity_buckets.py"
BASELINE_MODULE_PATH = SCRIPTS_DIR / "clean_tree_identity_baseline.py"
REPORT_MODULE_PATH = SCRIPTS_DIR / "clean_tree_report.py"
HARVEST_MODULE_PATH = SCRIPTS_DIR / "clean_tree_harvest.py"
WRITER_MODULE_PATH = SCRIPTS_DIR / "clean_tree_baseline_writer.py"

EXIT_FOUND = 1
EXIT_CANNOT_CHECK = 2


def _load_by_path(name, path):
    import importlib.util

    if not path.is_file():
        print(
            f"check-clean-tree: cannot find {name} at {path}. Without it this script has "
            "nothing to check and must not exit clean.",
            file=sys.stderr,
        )
        sys.exit(EXIT_CANNOT_CHECK)
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


harvest = _load_by_path("clean_tree_harvest", HARVEST_MODULE_PATH)
_fail_to_check = harvest._fail_to_check
_DOMAIN_SAFE = harvest._DOMAIN_SAFE
MIN_HARVESTED_TERMS = harvest.MIN_HARVESTED_TERMS
harvest_terms = harvest.harvest_terms
term_fingerprint = harvest.term_fingerprint
build_matchers = harvest.build_matchers
compile_buckets = harvest.compile_buckets

report = _load_by_path("clean_tree_report", REPORT_MODULE_PATH)
classify = report.classify
check_pattern_hits = report.check_pattern_hits
bucket_for = report.bucket_for


def git_tracked_paths(root):
    try:
        completed = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], capture_output=True, check=True)
    except FileNotFoundError:
        _fail_to_check("no `git` binary on PATH; this script reads the tree through git.")
    except subprocess.CalledProcessError as error:
        _fail_to_check(f"`git ls-files` failed in {root}: {error.stderr.decode('utf-8', 'replace').strip()}")
    paths = [chunk.decode("utf-8", "replace") for chunk in completed.stdout.split(b"\0") if chunk]
    if not paths:
        _fail_to_check(f"git lists zero tracked files under {root}; a broken check, not a clean tree.")
    return paths


def read_text_if_text(path):
    try:
        return path.read_bytes().decode("utf-8")
    except (UnicodeDecodeError, OSError):
        return None


PATH_LINENO = 0


def scan(root, rel_paths, combined, rules, manifest):
    counts, sites, pattern_hits, text_count, name_only_count = {}, {}, [], 0, 0
    deferred = tuple(prefix for prefix, _reason in manifest.DEFERRED_PREFIXES)
    for rel_path in rel_paths:
        if rel_path in manifest.SELF_REL_PATHS or rel_path.startswith(deferred):
            continue
        for match in combined.finditer(rel_path):
            counts[rel_path] = counts.get(rel_path, 0) + 1
            sites.setdefault(rel_path, []).append((PATH_LINENO, match.lastgroup))
        text = read_text_if_text(root / rel_path)
        if text is None:
            name_only_count += 1
            continue
        text_count += 1
        for lineno, line in enumerate(text.splitlines(), start=1):
            for match in combined.finditer(line):
                counts[rel_path] = counts.get(rel_path, 0) + 1
                sites.setdefault(rel_path, []).append((lineno, match.lastgroup))
            for rule_id, compiled, _meaning, _remedy in rules:
                for _match in compiled.finditer(line):
                    pattern_hits.append((rel_path, lineno, rule_id))
    if text_count == 0:
        _fail_to_check(
            f"{len(rel_paths)} tracked file(s) under {root} but zero opened and read as text; "
            "refusing to pass having inspected nothing."
        )
    return counts, sites, pattern_hits, text_count, name_only_count


def main(argv):
    manifest = _load_by_path("clean_tree_identity_manifest", MANIFEST_MODULE_PATH)
    declared_buckets = _load_by_path("clean_tree_identity_buckets", BUCKETS_MODULE_PATH)
    terms = harvest_terms(REPO_ROOT, manifest.IDENTITY_TERM_SOURCES)
    if len(terms) < MIN_HARVESTED_TERMS:
        _fail_to_check(
            f"harvested only {len(terms)} term(s), below the floor of {MIN_HARVESTED_TERMS}. The "
            "sources parsed but yielded almost nothing, so this run would have checked for "
            "almost nothing."
        )
    combined, rules = build_matchers(terms, manifest)
    buckets = compile_buckets(declared_buckets.OPEN_DECISION_BUCKETS, terms)
    counts, sites, pattern_hits, text_count, name_only_count = scan(
        REPO_ROOT, git_tracked_paths(REPO_ROOT), combined, rules, manifest
    )

    if "--write-baseline" in argv:
        load_bearing = {path for path, _reason in manifest.LOAD_BEARING}
        rows = sum(1 for path in counts if path not in load_bearing)
        previous = None
        if BASELINE_MODULE_PATH.is_file():
            previous = _load_by_path("clean_tree_identity_baseline", BASELINE_MODULE_PATH)
        writer = _load_by_path("clean_tree_baseline_writer", WRITER_MODULE_PATH)
        if writer.regeneration_is_refused(previous, len(terms), rows, "--accept-fewer-terms" in argv):
            return EXIT_CANNOT_CHECK
        writer.write_baseline(
            BASELINE_MODULE_PATH,
            counts,
            report.per_term_counts(sites),
            load_bearing,
            term_fingerprint(terms),
            len(terms),
        )
        return 0

    baseline_module = _load_by_path("clean_tree_identity_baseline", BASELINE_MODULE_PATH)
    if baseline_module.TERM_FINGERPRINT != term_fingerprint(terms):
        _fail_to_check(
            "the harvested term list has changed since the baseline was written, so every "
            "recorded count now describes a different set of terms. Re-run with "
            "--write-baseline and say in the commit message what changed in the sources."
        )
    reported, new, grew, stale, improved, swapped = classify(
        counts, sites, manifest, baseline_module.BASELINE
    )
    findings = (new, grew, stale, swapped) + check_pattern_hits(pattern_hits, manifest)

    failed = report.print_failures(findings, sites, buckets)
    report.print_declarations(manifest, reported, terms, improved)
    report.print_open_decisions(baseline_module.BASELINE, buckets)
    if failed:
        return EXIT_FOUND
    print(
        f"\ncheck-clean-tree: clean. {text_count + name_only_count} path(s) matched against the "
        f"term list by name; {text_count} of those also read line by line as text, and "
        f"{name_only_count} did not decode as UTF-8 and were checked by name alone (see the NOT "
        "checked note above for what that misses and what covers it). Nothing outside the "
        "declarations above."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
