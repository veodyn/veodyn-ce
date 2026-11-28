import ast
import re
from pathlib import Path

import pytest

from tests.query_runner.credential_scan import (
    credential_shaped_offenders_in_text,
    discover_tracked_text_files,
    scan_repo_for_credential_shaped_literals,
)

RUNNER_DIR = Path(__file__).resolve().parents[2] / "redash" / "query_runner"

SECRET_SHAPED = re.compile(
    r"""(?:
        [0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}
        | [0-9a-fA-F]{24,}
        | [A-Za-z0-9%+/=]{40,}
    )""",
    re.VERBOSE,
)

CREDENTIAL_NAME = re.compile(r"_(?:KEY|TOKEN|SECRET|PASSWORD|APPID)$")


def runner_sources():
    return sorted(p for p in RUNNER_DIR.glob("*.py") if p.name != "__init__.py")


def parse(path):
    return ast.parse(path.read_text(), filename=str(path))


def secret_shaped_defaults(tree):
    offenders = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Dict):
            continue
        for key, value in zip(node.keys, node.values):
            if (
                isinstance(key, ast.Constant)
                and key.value == "default"
                and isinstance(value, ast.Constant)
                and isinstance(value.value, str)
                and SECRET_SHAPED.search(value.value)
            ):
                offenders.append(f"line {getattr(key, 'lineno', '?')}: secret-shaped default")
    return offenders


def credential_named_constants(tree):
    offenders = []
    for node in tree.body:
        if isinstance(node, ast.Assign):
            targets = node.targets
            value = node.value
        elif isinstance(node, ast.AnnAssign) and node.value is not None:
            targets = [node.target]
            value = node.value
        else:
            continue
        if not (isinstance(value, ast.Constant) and isinstance(value.value, str)):
            continue
        for target in targets:
            if isinstance(target, ast.Name) and CREDENTIAL_NAME.search(target.id):
                offenders.append(f"line {node.lineno}: {target.id} is a credential-named constant")
    return offenders


@pytest.mark.parametrize("path", runner_sources(), ids=lambda p: p.name)
def test_no_secret_shaped_default(path):
    offenders = secret_shaped_defaults(parse(path))
    assert offenders == [], f"{path.name}: " + "; ".join(offenders)


@pytest.mark.parametrize("path", runner_sources(), ids=lambda p: p.name)
def test_no_credential_named_constant(path):
    offenders = credential_named_constants(parse(path))
    assert offenders == [], f"{path.name}: " + "; ".join(offenders)


def test_runner_sources_is_non_empty():
    sources = runner_sources()
    assert len(sources) > 20, (
        f"expected dozens of runner modules under {RUNNER_DIR}, found {len(sources)}; "
        "the guard must not pass vacuously because its source directory moved"
    )


def test_repo_has_no_credential_shaped_literals():
    offenders = scan_repo_for_credential_shaped_literals()
    assert offenders == [], "credential-shaped literal(s) found:\n" + "\n".join(offenders)


def test_discovery_never_silently_returns_nothing():
    root, rel_paths = discover_tracked_text_files()
    assert rel_paths, f"file discovery under {root} returned nothing"


def test_credential_shaped_literal_in_markdown_is_flagged():
    text = "Some doc text.\n\napi_key: 5f3759df1f3759df1f3759df1f3759df1f3759d\n\nmore text\n"
    offenders = credential_shaped_offenders_in_text("docs/example.md", text)
    assert offenders, "a hex-shaped credential literal in a markdown file must be flagged"


def test_empty_tracked_file_list_fails_the_guard():
    with pytest.raises(AssertionError):
        scan_repo_for_credential_shaped_literals(discover=lambda: (Path("/nonexistent"), []))


def test_repo_wide_scan_respects_excludes(tmp_path):
    fake_secret = "5f3759df1f3759df1f3759df1f3759df1f3759d"
    (tmp_path / "docs.md").write_text(f"leaked: {fake_secret}\n")
    vars_dir = tmp_path / "helm" / "depends" / "vars"
    vars_dir.mkdir(parents=True)
    (vars_dir / "values.yaml").write_text(f"leaked: {fake_secret}\n")
    node_modules_dir = tmp_path / "node_modules" / "somepkg"
    node_modules_dir.mkdir(parents=True)
    (node_modules_dir / "index.js").write_text(f"leaked: {fake_secret}\n")

    rel_paths = ["docs.md", "helm/depends/vars/values.yaml", "node_modules/somepkg/index.js"]
    offenders = scan_repo_for_credential_shaped_literals(discover=lambda: (tmp_path, rel_paths))

    flagged_paths = {offender.split(":", 1)[0] for offender in offenders}
    assert flagged_paths == {"docs.md", "helm/depends/vars/values.yaml"}


def test_extensionless_tracked_file_is_scanned_by_content(tmp_path):
    fake_secret = "5f3759df1f3759df1f3759df1f3759df1f3759d"
    (tmp_path / "secrets").write_text(f"leaked: {fake_secret}\n")
    rel_paths = ["secrets"]
    offenders = scan_repo_for_credential_shaped_literals(discover=lambda: (tmp_path, rel_paths))
    assert len(offenders) == 1
    assert offenders[0].startswith("secrets:")


def test_extensionless_binary_file_is_still_skipped(tmp_path):
    (tmp_path / "somebinary").write_bytes(b"\x00\x01\x02not-real-text\xff\xfe")
    rel_paths = ["somebinary"]
    offenders = scan_repo_for_credential_shaped_literals(discover=lambda: (tmp_path, rel_paths))
    assert offenders == []


def test_second_credential_on_a_line_is_flagged_even_when_the_first_is_allowlisted():
    allowlisted_id = "1S0mld7LMbUad8LYlo13Os9f7eNjw57MqVC0YiCd1Jis"
    real_secret = "5f3759df1f3759df1f3759df1f3759df1f3759d"
    text = f'sheet="{allowlisted_id}" leaked: {real_secret}\n'
    offenders = credential_shaped_offenders_in_text("redash/query_runner/google_spreadsheets.py", text)
    assert len(offenders) == 1
    assert real_secret in offenders[0]
    assert allowlisted_id not in offenders[0]


def test_dockerfile_and_dotenv_example_are_scanned():
    text = "ENV API_KEY=5f3759df1f3759df1f3759df1f3759df1f3759d\n"
    for rel_path in ("veodyn-de/Dockerfile", "veodyn-api/.env.example", "veodyn-de/.env.local.example"):
        offenders = credential_shaped_offenders_in_text(rel_path, text)
        assert offenders, f"{rel_path} must be scanned, not skipped as a non-text file"


def test_known_benign_literals_are_not_flagged():
    root, rel_paths = discover_tracked_text_files()
    targets = [
        p
        for p in rel_paths
        if p.endswith(
            (
                "query_runner/google_spreadsheets.py",
                "tests/query_runner/test_query_results.py",
                "tests/query_runner/test_mongodb.py",
            )
        )
    ]
    assert len(targets) >= 3, f"expected to find the three known-benign files under {root}, found {targets}"
    offenders = []
    for rel_path in targets:
        text = (root / rel_path).read_text(encoding="utf-8")
        offenders.extend(credential_shaped_offenders_in_text(rel_path, text))
    assert offenders == [], offenders
