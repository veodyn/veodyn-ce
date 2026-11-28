import importlib.util
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def _load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


known_values = _load("known_values")
known_values_git = _load("known_values_git")


def _matcher(who):
    try:
        return known_values.Matcher(known_values.load(known_values.resolve_path()))
    except known_values.FingerprintsUnavailable as error:
        print(
            f"{who}: cannot load credential fingerprints ({error}). Set ${known_values.ENV_VAR} or "
            f"create {known_values.DEFAULT_PATH}. Refusing to write anything.",
            file=sys.stderr,
        )
        return None


def _report(who, findings):
    for finding in findings:
        print(f"{who}: known credential value at {known_values_git.format_finding(*finding)}", file=sys.stderr)
    if findings:
        print(
            f"{who}: {len(findings)} occurrence(s) of a known credential value. Nothing was written. "
            "Replace each with an obviously synthetic value first.",
            file=sys.stderr,
        )


def refuses_tree(repo, rev, paths, who):
    matcher = _matcher(who)
    if matcher is None:
        return True
    findings = known_values_git.scan_paths_at(matcher, repo, rev, paths)
    _report(who, findings)
    return bool(findings)


def refuses_commits(repo, commits, travelling_paths, who):
    matcher = _matcher(who)
    if matcher is None:
        return True
    findings = []
    for commit in commits:
        findings.extend(known_values_git.scan_paths_at(matcher, repo, commit, travelling_paths(commit)))
        message = subprocess.run(
            ["git", "-C", str(repo), "log", "-1", "--format=%B", commit], capture_output=True, check=True
        ).stdout
        for number, label in matcher.scan_bytes(message):
            findings.append((commit, known_values_git.MESSAGE, number, label))
    _report(who, findings)
    return bool(findings)
