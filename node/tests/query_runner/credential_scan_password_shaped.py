import importlib.util
from pathlib import Path


def _load_core_module():
    path = Path(__file__).resolve().parent / "credential_scan_password_shaped_core.py"
    spec = importlib.util.spec_from_file_location("credential_scan_password_shaped_core", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_core = _load_core_module()
looks_like_deploy_config_file = _core.looks_like_deploy_config_file
_password_shaped_findings_in_line = _core.password_shaped_findings_in_line


def password_shaped_matches_in_line(line):
    for description, _literal in _password_shaped_findings_in_line(line):
        yield description


def password_shaped_matches_in_text(rel_path, text):
    if rel_path.endswith(".example"):
        return []
    if not looks_like_deploy_config_file(rel_path):
        return []
    matches = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        for description in password_shaped_matches_in_line(line):
            matches.append((lineno, description))
    return matches


def password_shaped_offenders_in_text(rel_path, text):
    return [
        f"{rel_path}:{lineno}: password-shaped {description}"
        for lineno, description in password_shaped_matches_in_text(rel_path, text)
    ]


def password_shaped_lengths_in_text(rel_path, text):
    if rel_path.endswith(".example"):
        return []
    if not looks_like_deploy_config_file(rel_path):
        return []
    lengths = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        for description, literal in _password_shaped_findings_in_line(line):
            lengths.append((lineno, description, len(literal)))
    return lengths
