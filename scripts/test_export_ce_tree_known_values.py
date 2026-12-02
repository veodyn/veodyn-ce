import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from known_values_test_support import SCRIPTS, fingerprint_file, git_repo

SYNTHETIC = "synthetic-fixture-value-0001"
COPIED = (
    "export-ce-tree.py",
    "public_tree_forbidden_paths.py",
    "public_tree_forbidden_documents.py",
    "public_tree_forbidden_private.py",
    "known_values.py",
    "known_values_git.py",
    "known_values_gate.py",
)


def repo_with(text, tmp):
    repo = git_repo(tmp / "repo", {"app/a.ts": text})
    (repo / "scripts").mkdir()
    for name in COPIED:
        shutil.copy(SCRIPTS / name, repo / "scripts" / name)
    return repo


def export(repo, out, fingerprints):
    return subprocess.run(
        [sys.executable, str(repo / "scripts" / "export-ce-tree.py"), str(out)],
        capture_output=True,
        text=True,
        env=dict(os.environ, VEODYN_CREDENTIAL_FINGERPRINTS=str(fingerprints)),
    )


class ExportRefusesKnownValues(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.fp = fingerprint_file(self.tmp / "fp", [("fixture/SYNTHETIC_KEY", SYNTHETIC)])

    def test_a_known_value_at_the_ref_refuses_before_the_output_exists(self):
        repo = repo_with(f"const v = '{SYNTHETIC}'\n", self.tmp)
        out = self.tmp / "out"
        result = export(repo, out, self.fp)
        self.assertEqual(result.returncode, 1)
        self.assertIn("app/a.ts:1 fixture/SYNTHETIC_KEY", result.stderr)
        self.assertNotIn(SYNTHETIC, result.stdout + result.stderr)
        self.assertFalse(out.exists())

    def test_missing_fingerprints_refuse_before_the_output_exists(self):
        repo = repo_with("const v = 1\n", self.tmp)
        out = self.tmp / "out"
        result = export(repo, out, self.tmp / "absent.json")
        self.assertEqual(result.returncode, 1)
        self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
