import importlib.util
import subprocess
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parent


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


gate = load(SCRIPTS_DIR / "check-clean-tree.py", "check_clean_tree_under_test")
manifest = load(SCRIPTS_DIR / "clean_tree_identity_manifest.py", "clean_tree_manifest_under_test")
declared_buckets = load(SCRIPTS_DIR / "clean_tree_identity_buckets.py", "clean_tree_buckets_under_test")
baseline = load(SCRIPTS_DIR / "clean_tree_identity_baseline.py", "clean_tree_baseline_under_test")
report = load(SCRIPTS_DIR / "clean_tree_report.py", "clean_tree_report_under_test")
writer = load(SCRIPTS_DIR / "clean_tree_baseline_writer.py", "clean_tree_writer_under_test")

TERMS = gate.harvest_terms(REPO_ROOT, manifest.IDENTITY_TERM_SOURCES)

BUCKETS = gate.compile_buckets(declared_buckets.OPEN_DECISION_BUCKETS, TERMS)

PLANTABLE = next(pattern for _index, _source, pattern in TERMS if gate._DOMAIN_SAFE.match(pattern))


def git(root, *args):
    subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)


def make_repo(root, files):
    git(root, "init", "-q")
    for rel_path, content in files.items():
        path = root / rel_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
    git(root, "add", "--", *files)
    return root


def scan_repo(root, files):
    make_repo(root, files)
    combined, rules = gate.build_matchers(TERMS, manifest)
    return gate.scan(root, gate.git_tracked_paths(root), combined, rules, manifest)
