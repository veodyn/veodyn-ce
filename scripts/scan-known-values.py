#!/usr/bin/env python3
import argparse
import importlib.util
import os
import sys
from pathlib import Path

EXIT_FOUND = 1
EXIT_CANNOT_SCAN = 2
HERE = Path(__file__).resolve().parent

USAGE = """Fail when a tree or a git log contains a value from the credential fingerprint file.

The fingerprint file holds salted HMAC-SHA256 digests of real values and the length of each.
Every run of non-whitespace text is hashed at every offset for every recorded length, so a
value is found inside prose, a URL or a longer token. Output names a location and the
fingerprint's label, never the matched text.

    scan-known-values.py                       scan the git-tracked files under --root
    git log -p --all | scan-known-values.py --git-log
"""


def _load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


known_values = _load("known_values")
known_values_git = _load("known_values_git")


def parse_args(argv):
    parser = argparse.ArgumentParser(description=USAGE, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fingerprints", help=f"default: ${known_values.ENV_VAR}, else {known_values.DEFAULT_PATH}")
    parser.add_argument("--root", default=".", help="tree to scan (default: the current directory)")
    parser.add_argument("--git-log", action="store_true", help="read `git log -p` output on stdin")
    parser.add_argument("--cache", help="file of content digests already found clean; read and rewritten")
    parser.add_argument("--jobs", type=int, default=os.cpu_count() or 1, help="worker processes (default: cpu count)")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    path = known_values.resolve_path(args.fingerprints)
    try:
        matcher = known_values.Matcher(known_values.load(path))
    except known_values.FingerprintsUnavailable as error:
        print(f"scan-known-values: cannot load fingerprints, refusing to pass: {error}", file=sys.stderr)
        return EXIT_CANNOT_SCAN
    if args.git_log:
        findings = list(known_values_git.scan_git_log(matcher, sys.stdin.buffer))
    else:
        findings = known_values_git.scan_worktree(matcher, args.root, cache_path=args.cache, jobs=args.jobs)
    for finding in findings:
        print(known_values_git.format_finding(*finding))
    if findings:
        print(
            f"scan-known-values: {len(findings)} occurrence(s) of a known credential value. "
            "Replace each with an obviously synthetic value.",
            file=sys.stderr,
        )
        return EXIT_FOUND
    print(f"scan-known-values: clean against {len(matcher.entries)} fingerprint(s).", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
