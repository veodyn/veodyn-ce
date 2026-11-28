import importlib.util
import re
import subprocess
from pathlib import Path


def _load_sibling_module(stem):
    path = Path(__file__).resolve().parent / f"{stem}.py"
    spec = importlib.util.spec_from_file_location(stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_allowlist = _load_sibling_module("credential_scan_allowlist")
_known_exceptions = _load_sibling_module("credential_scan_known_exceptions")
_file_filters = _load_sibling_module("credential_scan_file_filters")
_password_shaped = _load_sibling_module("credential_scan_password_shaped")
ALLOWLISTED_LITERALS = _allowlist.ALLOWLISTED_LITERALS
_is_allowlisted = _allowlist._is_allowlisted
KNOWN_EXCEPTIONS = _known_exceptions.KNOWN_EXCEPTIONS
known_exception_for = _known_exceptions.known_exception_for
EXCLUDE_DIR_NAMES = _file_filters.EXCLUDE_DIR_NAMES
LOCKFILE_NAMES = _file_filters.LOCKFILE_NAMES
TEXT_EXTENSIONS = _file_filters.TEXT_EXTENSIONS
read_text_if_plausibly_text = _file_filters.read_text_if_plausibly_text
password_shaped_matches_in_text = _password_shaped.password_shaped_matches_in_text
password_shaped_offenders_in_text = _password_shaped.password_shaped_offenders_in_text
password_shaped_lengths_in_text = _password_shaped.password_shaped_lengths_in_text

CREDENTIAL_SHAPED = re.compile(
    r"""(?:
        [0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}
        | [0-9a-fA-F]{24,}
        | (?=[A-Za-z0-9+=]*[0-9])[A-Za-z0-9+=]{40,}
    )""",
    re.VERBOSE,
)


SELF_PATHS = (
    "tests/query_runner/credential_scan.py",
    "tests/query_runner/credential_scan_allowlist.py",
    "tests/query_runner/credential_scan_known_exceptions.py",
    "tests/query_runner/credential_scan_file_filters.py",
    "tests/query_runner/credential_scan_password_shaped.py",
    "tests/query_runner/credential_scan_password_shaped_core.py",
    "tests/query_runner/test_no_embedded_credentials.py",
)


def is_excluded(rel_path):
    return _file_filters.is_excluded(rel_path, SELF_PATHS)


def credential_shaped_offenders_in_text(rel_path, text):
    offenders = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        for match in CREDENTIAL_SHAPED.finditer(line):
            if _is_allowlisted(rel_path, match.group()):
                continue
            offenders.append(f"{rel_path}:{lineno}: credential-shaped literal {match.group()!r}")
    return offenders


def discover_tracked_text_files():
    redash_root = Path(__file__).resolve().parents[2]
    try:
        toplevel = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=redash_root,
            capture_output=True,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        toplevel = None

    if toplevel is not None and toplevel.returncode == 0 and toplevel.stdout.strip():
        root = Path(toplevel.stdout.strip())
        listed = subprocess.run(["git", "ls-files"], cwd=root, capture_output=True, text=True, timeout=60)
        rel_paths = [line for line in listed.stdout.splitlines() if line]
        return root, rel_paths

    rel_paths = [p.relative_to(redash_root).as_posix() for p in redash_root.rglob("*") if p.is_file()]
    return redash_root, rel_paths


def scan_repo_for_credential_shaped_literals(discover=discover_tracked_text_files):
    root, rel_paths = discover()
    assert rel_paths, (
        f"the repo-wide credential scan found zero files under {root}; that is a broken "
        "discovery step, not a clean repo, and must not let this guard pass vacuously"
    )
    offenders = []
    for rel_path in rel_paths:
        if is_excluded(rel_path):
            continue
        text = read_text_if_plausibly_text(root / rel_path)
        if text is None:
            continue
        if known_exception_for(rel_path) is not None:
            continue
        offenders.extend(credential_shaped_offenders_in_text(rel_path, text))
    return offenders
