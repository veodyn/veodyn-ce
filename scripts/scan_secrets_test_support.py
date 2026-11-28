import importlib.util
import re
from pathlib import Path
from types import SimpleNamespace

REPO_ROOT = Path(__file__).resolve().parent.parent
CREDENTIAL_SCAN_PATH = REPO_ROOT / "node" / "tests" / "query_runner" / "credential_scan.py"

_UUID_SHAPE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
_HEX_SHAPE = re.compile(r"^[0-9a-fA-F]{24,}$")


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_credential_scan_real = load(CREDENTIAL_SCAN_PATH, "credential_scan_under_test")
scan_secrets = load(REPO_ROOT / "scripts" / "scan-secrets.py", "scan_secrets_under_test")

MONITORED_PREFIXES = scan_secrets._coverage.SENTINEL_PREFIXES


def shape_description(literal):
    if _UUID_SHAPE.match(literal):
        return "uuid-shaped literal"
    if _HEX_SHAPE.match(literal):
        return f"hex-shaped literal, {len(literal)} chars"
    return f"base64-like literal, {len(literal)} chars"


def fake_credential_scan(root, rel_paths, excluded=frozenset(), known_exceptions=(), read_text=None):
    def known_exception_for(rel_path):
        for exception in known_exceptions:
            if rel_path == exception["path"]:
                return exception
        return None

    return SimpleNamespace(
        discover_tracked_text_files=lambda: (root, rel_paths),
        is_excluded=lambda rel_path: rel_path in excluded,
        read_text_if_plausibly_text=read_text or _credential_scan_real.read_text_if_plausibly_text,
        _is_allowlisted=lambda rel_path, literal: False,
        CREDENTIAL_SHAPED=_credential_scan_real.CREDENTIAL_SHAPED,
        TEXT_EXTENSIONS=_credential_scan_real.TEXT_EXTENSIONS,
        password_shaped_lengths_in_text=_credential_scan_real.password_shaped_lengths_in_text,
        KNOWN_EXCEPTIONS=known_exceptions,
        known_exception_for=known_exception_for,
    )


def full_coverage_tree(root, extra_rel_paths=()):
    rel_paths = []
    for prefix in MONITORED_PREFIXES:
        (root / prefix).mkdir(parents=True, exist_ok=True)
        for n in (1, 2):
            rel = f"{prefix}real{n}.txt"
            (root / rel).write_text(f"nothing credential-shaped here, file {n}\n")
            rel_paths.append(rel)
    (root / "root-file.txt").write_text("nothing credential-shaped here\n")
    rel_paths.append("root-file.txt")
    rel_paths.extend(extra_rel_paths)
    return rel_paths


def write_screenshots(root, prefix, count):
    (root / prefix).mkdir(parents=True, exist_ok=True)
    rel_paths = []
    for n in range(count):
        rel = f"{prefix}shot{n}.png"
        (root / rel).write_bytes(b"\x89PNG\r\n\x1a\n" + bytes(64) + b"IEND")
        rel_paths.append(rel)
    return rel_paths


def write_prose(root, prefix, count, on_disk=True):
    (root / prefix).mkdir(parents=True, exist_ok=True)
    rel_paths = []
    for n in range(count):
        rel = f"{prefix}page{n}.md"
        if on_disk:
            (root / rel).write_text(f"# page {n}\n\nnothing credential-shaped here\n")
        rel_paths.append(rel)
    return rel_paths
