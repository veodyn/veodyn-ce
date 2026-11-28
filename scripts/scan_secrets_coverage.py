import math
import sys
from pathlib import Path

SENTINEL_PREFIXES = ("app/", "docs/", "api/", "node/", "helm/", "scripts/", "ci/", "compose/")
ROOT_LABEL = "<repo-root files>"
MIN_SCAN_COVERAGE_RATIO = 0.5
MAX_TEXT_EXTENSION_BINARY_SHARE = 0.05


def sentinel_group(rel_path):
    for prefix in SENTINEL_PREFIXES:
        if rel_path.startswith(prefix):
            return prefix
    if "/" not in rel_path:
        return ROOT_LABEL
    return None


def new_group_counter():
    return dict.fromkeys(SENTINEL_PREFIXES + (ROOT_LABEL,), 0)


def read_text_or_binary(full_path, read_text_if_plausibly_text):
    text = read_text_if_plausibly_text(full_path)
    if text is not None:
        return text, False
    try:
        with open(full_path, "rb"):
            pass
    except OSError:
        return None, False
    return None, True


class CoverageCounts:
    def __init__(self, text_extensions):
        self._text_extensions = text_extensions
        self.discovered = new_group_counter()
        self.scanned = new_group_counter()
        self.binary = new_group_counter()
        self.text_extension_discovered = 0
        self.text_extension_binary = 0

    def count_discovered(self, group, rel_path):
        self.discovered[group] += 1
        if Path(rel_path).suffix in self._text_extensions:
            self.text_extension_discovered += 1

    def count_binary(self, group, rel_path):
        self.binary[group] += 1
        if Path(rel_path).suffix in self._text_extensions:
            self.text_extension_binary += 1

    def count_scanned(self, group):
        self.scanned[group] += 1


def _refuse(message):
    print(f"scan-secrets: {message}", file=sys.stderr)
    sys.exit(2)


def _enforce_binary_sniff_sanity(counts):
    total = counts.text_extension_discovered
    if total == 0:
        return
    share = counts.text_extension_binary / total
    if share > MAX_TEXT_EXTENSION_BINARY_SHARE:
        _refuse(
            f"{counts.text_extension_binary}/{total} discovered files whose extension is on the "
            f"scan's text-extension allowlist read as BINARY content ({share:.1%}, above the "
            f"permitted {MAX_TEXT_EXTENSION_BINARY_SHARE:.0%}). Those two judgements are supposed "
            "to agree, and the coverage denominator below subtracts whatever the content sniff "
            "calls binary, so a sniff that misreads text as binary would hide a narrowed scan "
            "behind a healthy-looking ratio. Refusing to pass on a ratio computed from a sniff "
            "that looks broken."
        )


def enforce_coverage(counts):
    _enforce_binary_sniff_sanity(counts)
    for group, discovered_count in counts.discovered.items():
        if discovered_count == 0:
            _refuse(
                f"zero files were discovered under {group!r} at all; this monorepo always tracks "
                "files there, so discovery itself narrowed (a sparse checkout, or the redash-only "
                "fallback with no `git` binary or no reachable .git). Refusing to pass having "
                "checked only part of the monorepo."
            )
        binary_count = counts.binary[group]
        scannable_count = discovered_count - binary_count
        if scannable_count <= 0:
            _refuse(
                f"all {discovered_count} file(s) discovered under {group!r} read as binary content, "
                "so there is nothing there this scan could have inspected as text. A monitored area "
                "of this monorepo is never wholly binary; either discovery narrowed to its assets or "
                "the text sniff is broken. Refusing to pass having inspected nothing there."
            )
        required = max(1, math.ceil(scannable_count * MIN_SCAN_COVERAGE_RATIO))
        scanned_count = counts.scanned[group]
        if scanned_count < required:
            _refuse(
                f"only {scanned_count}/{scannable_count} scannable files discovered under "
                f"{group!r} were actually scanned, below the required {required} "
                f"({MIN_SCAN_COVERAGE_RATIO:.0%} of scannable). Scannable excludes the "
                f"{binary_count} of {discovered_count} discovered file(s) whose content is not text "
                "at all, so this is not screenshots: either real text files there were excluded or "
                "unreadable far more than usual, or discovery itself narrowed after listing the "
                "paths by name. Refusing to pass having checked only part of the monorepo."
            )
