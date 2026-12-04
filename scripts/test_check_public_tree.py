import contextlib
import importlib.util
import io
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent


def _load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


checker = _load(SCRIPTS_DIR / "check-public-tree.py", "check_public_tree_under_test")
manifest = _load(SCRIPTS_DIR / "public_tree_forbidden_paths.py", "public_tree_forbidden_paths_under_test")
private = _load(SCRIPTS_DIR / "public_tree_forbidden_private.py", "public_tree_forbidden_private_under_test")

PHASE_3_DELETIONS = (
    "helm/envs/secrets",
    "helm/envs/veodyn-api-prod/values.yaml",
    "helm/depends/seed_flow_dev.sh",
    "helm/depends/vars/veodyn-de/flow-prod-values.yml",
    "helm/deploy.sh",
    "ci/init-prod.yaml",
    "ci/init-dev.yaml",
    "docs/bug-evidence/VD-002-archive-search-ignored.png",
    "docs/bugs.md",
    "docs/coverage.md",
    "docs/dev-redash.md",
    "docs/local-la-metro-stack.md",
    "product-critic-output/report.md",
    ".harness/reflections/2026-07-26.md",
    ".mcp.json",
)


def git(root, *args):
    subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)


def make_repo(root, tracked=(), untracked=(), gitignore=None):
    git(root, "init", "-q")
    if gitignore is not None:
        (root / ".gitignore").write_text(gitignore)
    for rel_path in tracked:
        path = root / rel_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("placeholder\n")
    if tracked:
        git(root, "add", "--", *tracked)
    for rel_path in untracked:
        path = root / rel_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("placeholder\n")
    return root


class TestPlantedPathIsRejected(unittest.TestCase):
    def test_tracked_forbidden_path_is_found_and_named(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp), tracked=["README.md", "helm/envs/values-dev.yaml"])

            tracked_matches, untracked_matches = checker.check_tree(root, manifest.FORBIDDEN_PATHS)

            self.assertEqual(untracked_matches, [])
            self.assertEqual(len(tracked_matches), 1)
            entry, reason, matched = tracked_matches[0]
            self.assertEqual(entry, "helm/envs/")
            self.assertEqual(matched, ["helm/envs/values-dev.yaml"])
            self.assertTrue(reason)

    def test_report_prints_the_offending_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp), tracked=["README.md", "helm/envs/secrets"])
            tracked_matches, _ = checker.check_tree(root, manifest.FORBIDDEN_PATHS)

            buffer = io.StringIO()
            with contextlib.redirect_stdout(buffer):
                checker._print_matches("heading", tracked_matches, "remedy")
            output = buffer.getvalue()

            self.assertIn("helm/envs/secrets", output)
            self.assertIn("helm/envs/", output)
            self.assertNotIn("placeholder", output)

    def test_untracked_forbidden_path_is_found_separately(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp), tracked=["README.md"], untracked=[".mcp.json"])

            tracked_matches, untracked_matches = checker.check_tree(root, manifest.FORBIDDEN_PATHS)

            self.assertEqual(tracked_matches, [])
            self.assertEqual([entry for entry, _, _ in untracked_matches], [".mcp.json"])

    def test_gitignored_forbidden_path_is_not_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(
                Path(tmp),
                tracked=["README.md"],
                untracked=["product-critic-output/report.md"],
                gitignore="product-critic-output/\n",
            )

            tracked_matches, untracked_matches = checker.check_tree(root, manifest.FORBIDDEN_PATHS)

            self.assertEqual(tracked_matches, [])
            self.assertEqual(untracked_matches, [])

    def test_clean_tree_reports_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp), tracked=["README.md", "helm/charts/app/values.yaml"])

            self.assertEqual(checker.check_tree(root, manifest.FORBIDDEN_PATHS), ([], []))


class TestGuardCannotPassVacuously(unittest.TestCase):
    def test_empty_repository_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp))

            with self.assertRaises(SystemExit) as ctx:
                checker.check_tree(root, manifest.FORBIDDEN_PATHS)
            self.assertEqual(ctx.exception.code, checker.EXIT_CANNOT_CHECK)

    def test_missing_manifest_module_exits_2(self):
        with self.assertRaises(SystemExit) as ctx:
            checker._load_by_path("gone", SCRIPTS_DIR / "no-such-manifest.py")
        self.assertEqual(ctx.exception.code, checker.EXIT_CANNOT_CHECK)


class TestExportMode(unittest.TestCase):
    SYNTHETIC_DEFERRED = (("docs/synthetic-deferral/", "a deferral invented by this test"),)

    def test_a_deferred_path_passes_by_default_and_fails_on_export(self):
        deferred_entry = self.SYNTHETIC_DEFERRED[0][0]
        planted = f"{deferred_entry.rstrip('/')}/planted.md"

        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp), tracked=["README.md", planted])

            self.assertEqual(checker.check_tree(root, manifest.FORBIDDEN_PATHS), ([], []))

            tracked, _ = checker.check_tree(root, tuple(manifest.FORBIDDEN_PATHS) + self.SYNTHETIC_DEFERRED)
            self.assertEqual([entry for entry, _, _ in tracked], [deferred_entry])
            self.assertEqual([matched for _, _, matched in tracked], [[planted]])

    def test_export_does_not_narrow_what_the_default_run_checks(self):
        entry = manifest.FORBIDDEN_PATHS[0][0]
        planted = f"{entry.rstrip('/')}/planted.md" if entry.endswith("/") else entry

        with tempfile.TemporaryDirectory() as tmp:
            root = make_repo(Path(tmp), tracked=["README.md", planted])

            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                code = checker.main(["--export", "--root", str(root)])

            self.assertEqual(code, checker.EXIT_FOUND)

    def test_docs_superpowers_is_forbidden_rather_than_deferred(self):
        forbidden = {entry for entry, _ in manifest.FORBIDDEN_PATHS}
        deferred = {entry for entry, _ in manifest.DEFERRED_PATHS}
        self.assertIn("docs/superpowers/", forbidden)
        self.assertNotIn("docs/superpowers/", deferred)


class TestMatchingRule(unittest.TestCase):
    def test_trailing_slash_entry_matches_anything_beneath_it(self):
        self.assertTrue(checker.path_matches("helm/envs/veodyn-api-prod/values.yaml", "helm/envs/"))
        self.assertFalse(checker.path_matches("helm/charts/redash/values.yaml", "helm/envs/"))

    def test_entry_without_a_trailing_slash_matches_exactly(self):
        self.assertTrue(checker.path_matches("docs/bugs.md", "docs/bugs.md"))
        self.assertFalse(checker.path_matches("docs/bugs-triage.md", "docs/bugs.md"))


class TestManifest(unittest.TestCase):
    def test_every_phase_3_deletion_is_covered(self):
        entries = [entry for entry, _ in manifest.FORBIDDEN_PATHS]
        for rel_path in PHASE_3_DELETIONS:
            with self.subTest(rel_path=rel_path):
                self.assertTrue(
                    any(checker.path_matches(rel_path, entry) for entry in entries),
                    f"{rel_path} was deleted in Phase 3 but no manifest entry covers it",
                )

    def test_every_entry_states_a_reason(self):
        for entry, reason in manifest.FORBIDDEN_PATHS + manifest.DEFERRED_PATHS:
            with self.subTest(entry=entry):
                self.assertTrue(entry)
                self.assertTrue(reason.strip())

    def test_every_private_entry_is_forbidden(self):
        forbidden = {entry for entry, _ in manifest.FORBIDDEN_PATHS}
        for entry, _reason in private.PRIVATE_PATHS:
            with self.subTest(entry=entry):
                self.assertIn(entry, forbidden)

    def test_no_path_is_both_forbidden_and_deferred(self):
        forbidden = {entry for entry, _ in manifest.FORBIDDEN_PATHS}
        deferred = {entry for entry, _ in manifest.DEFERRED_PATHS}
        self.assertEqual(forbidden & deferred, set())


if __name__ == "__main__":
    unittest.main()
