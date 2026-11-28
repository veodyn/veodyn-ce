import tempfile
import unittest
from pathlib import Path

from scan_secrets_test_support import (
    REPO_ROOT,
    _credential_scan_real,
    fake_credential_scan,
    full_coverage_tree,
    scan_secrets,
    shape_description,
)


def _position(lineno, literal):
    return (lineno, f"credential-shaped: {shape_description(literal)}")


class TestKnownExceptions(unittest.TestCase):
    _FAKE_LITERAL_A = "a" * 24
    _FAKE_LITERAL_SAME_SHAPE = "b" * 24
    _FAKE_LITERAL_DIFFERENT_SHAPE = "c" * 40

    def _scratch_tree(self, tmp, secrets_file_text):
        root = Path(tmp)
        except_dir = root / "helm" / "envs"
        except_dir.mkdir(parents=True)
        (except_dir / "secrets").write_text(secrets_file_text)
        rel_paths = full_coverage_tree(root, extra_rel_paths=["helm/envs/secrets"])
        return root, rel_paths

    def test_exception_suppresses_finding_and_records_the_position(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, rel_paths = self._scratch_tree(tmp, f"leaked: {self._FAKE_LITERAL_A}\n")
            known_exceptions = (
                {
                    "path": "helm/envs/secrets",
                    "reason": "test reason",
                    "removed_by": "test phase",
                    "suppressed_positions": (_position(1, self._FAKE_LITERAL_A),),
                },
            )
            credential_scan = fake_credential_scan(root, rel_paths, known_exceptions=known_exceptions)

            _, findings, exception_report = scan_secrets.scan(credential_scan)

            self.assertEqual(findings, [])
            self.assertEqual(
                exception_report["helm/envs/secrets"]["suppressed_positions"],
                [_position(1, self._FAKE_LITERAL_A)],
            )
            self.assertEqual(scan_secrets._exceptions.print_exception_report(exception_report), [])

    def test_exception_fails_when_credential_is_substituted_with_a_different_shape(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, rel_paths = self._scratch_tree(tmp, f"leaked: {self._FAKE_LITERAL_A}\n")
            known_exceptions = (
                {
                    "path": "helm/envs/secrets",
                    "reason": "test reason",
                    "removed_by": "test phase",
                    "suppressed_positions": (_position(1, self._FAKE_LITERAL_A),),
                },
            )
            credential_scan = fake_credential_scan(root, rel_paths, known_exceptions=known_exceptions)
            _, before_findings, before_report = scan_secrets.scan(credential_scan)
            self.assertEqual(before_findings, [])
            self.assertEqual(scan_secrets._exceptions.print_exception_report(before_report), [])

            (root / "helm" / "envs" / "secrets").write_text(f"leaked: {self._FAKE_LITERAL_DIFFERENT_SHAPE}\n")
            _, after_findings, after_report = scan_secrets.scan(credential_scan)

            self.assertEqual(after_findings, [])
            self.assertEqual(
                after_report["helm/envs/secrets"]["suppressed_positions"],
                [_position(1, self._FAKE_LITERAL_DIFFERENT_SHAPE)],
            )
            self.assertEqual(scan_secrets._exceptions.print_exception_report(after_report), ["helm/envs/secrets"])

    def test_exception_does_not_catch_same_line_same_shape_substitution(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, rel_paths = self._scratch_tree(tmp, f"leaked: {self._FAKE_LITERAL_A}\n")
            known_exceptions = (
                {
                    "path": "helm/envs/secrets",
                    "reason": "test reason",
                    "removed_by": "test phase",
                    "suppressed_positions": (_position(1, self._FAKE_LITERAL_A),),
                },
            )
            credential_scan = fake_credential_scan(root, rel_paths, known_exceptions=known_exceptions)
            scan_secrets.scan(credential_scan)

            (root / "helm" / "envs" / "secrets").write_text(f"leaked: {self._FAKE_LITERAL_SAME_SHAPE}\n")
            _, after_findings, after_report = scan_secrets.scan(credential_scan)

            self.assertEqual(after_findings, [])
            self.assertEqual(
                after_report["helm/envs/secrets"]["suppressed_positions"],
                [_position(1, self._FAKE_LITERAL_SAME_SHAPE)],
            )
            self.assertEqual(scan_secrets._exceptions.print_exception_report(after_report), [])

    def test_exception_fails_when_all_recorded_credentials_are_gone(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, rel_paths = self._scratch_tree(tmp, "nothing credential-shaped here\n")
            known_exceptions = (
                {
                    "path": "helm/envs/secrets",
                    "reason": "test reason",
                    "removed_by": "test phase",
                    "suppressed_positions": (_position(1, self._FAKE_LITERAL_A),),
                },
            )
            credential_scan = fake_credential_scan(root, rel_paths, known_exceptions=known_exceptions)

            _, findings, exception_report = scan_secrets.scan(credential_scan)

            self.assertEqual(findings, [])
            self.assertEqual(exception_report["helm/envs/secrets"]["suppressed_positions"], [])
            self.assertEqual(
                scan_secrets._exceptions.print_exception_report(exception_report), ["helm/envs/secrets"]
            )

    def test_exception_notes_but_does_not_fail_on_partial_rotation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, rel_paths = self._scratch_tree(tmp, f"leaked: {self._FAKE_LITERAL_A}\n")
            known_exceptions = (
                {
                    "path": "helm/envs/secrets",
                    "reason": "test reason",
                    "removed_by": "test phase",
                    "suppressed_positions": (
                        _position(1, self._FAKE_LITERAL_A),
                        _position(2, self._FAKE_LITERAL_DIFFERENT_SHAPE),
                    ),
                },
            )
            credential_scan = fake_credential_scan(root, rel_paths, known_exceptions=known_exceptions)

            _, findings, exception_report = scan_secrets.scan(credential_scan)

            self.assertEqual(findings, [])
            self.assertEqual(
                exception_report["helm/envs/secrets"]["suppressed_positions"],
                [_position(1, self._FAKE_LITERAL_A)],
            )
            self.assertEqual(scan_secrets._exceptions.print_exception_report(exception_report), [])


class TestKnownExceptionsExpire(unittest.TestCase):
    def test_known_exception_paths_still_exist(self):
        for exception in _credential_scan_real.KNOWN_EXCEPTIONS:
            path = REPO_ROOT / exception["path"]
            self.assertTrue(
                path.exists(),
                f"KNOWN_EXCEPTIONS path {exception['path']!r} no longer exists; delete this "
                "entry from KNOWN_EXCEPTIONS instead of leaving it as dead config",
            )


class TestExtraAllowlistExpires(unittest.TestCase):
    def test_extra_allowlisted_paths_still_exist(self):
        _, tracked_rel_paths = _credential_scan_real.discover_tracked_text_files()
        for index, (path_suffix, _literal) in enumerate(scan_secrets._extra_allowlist.EXTRA_ALLOWLISTED_LITERALS):
            self.assertTrue(
                any(rel_path.endswith(path_suffix) for rel_path in tracked_rel_paths),
                f"EXTRA_ALLOWLISTED_LITERALS entry {index} is scoped to {path_suffix!r}, and no "
                "tracked file's path ends with that any more; delete this entry from "
                "EXTRA_ALLOWLISTED_LITERALS instead of leaving it as dead config that keeps its "
                "literal in a module the scan does not read",
            )


if __name__ == "__main__":
    unittest.main()
