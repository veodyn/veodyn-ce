import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from scan_secrets_known_exceptions_test import (
    TestExtraAllowlistExpires,
    TestKnownExceptions,
    TestKnownExceptionsExpire,
)
from scan_secrets_test_support import (
    fake_credential_scan,
    full_coverage_tree,
    scan_secrets,
    write_prose,
    write_screenshots,
)

_ = (TestKnownExceptions, TestKnownExceptionsExpire, TestExtraAllowlistExpires)


def assert_refuses(testcase, credential_scan):
    stderr = io.StringIO()
    with contextlib.redirect_stderr(stderr), testcase.assertRaises(SystemExit) as ctx:
        scan_secrets.scan(credential_scan)
    testcase.assertEqual(ctx.exception.code, 2)
    return stderr.getvalue()


class TestScanSentinelProvesFilesWereActuallyRead(unittest.TestCase):
    def test_zero_files_actually_scanned_overall_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rel_paths = ["app/missing.ts", "docs/missing.md"]
            credential_scan = fake_credential_scan(root, rel_paths)

            message = assert_refuses(self, credential_scan)
            self.assertIn("zero were actually opened and scanned", message)

    def test_full_coverage_tree_does_not_exit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rel_paths = full_coverage_tree(root)
            credential_scan = fake_credential_scan(root, rel_paths)

            returned_root, findings, exception_report = scan_secrets.scan(credential_scan)

            self.assertEqual(returned_root, root)
            self.assertEqual(findings, [])
            self.assertEqual(exception_report, {})

    def test_prefix_present_by_name_but_wholly_missing_from_disk_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rel_paths = full_coverage_tree(root, extra_rel_paths=["api/missing.py"])
            (root / "api" / "real1.txt").unlink()
            (root / "api" / "real2.txt").unlink()
            credential_scan = fake_credential_scan(root, rel_paths)

            message = assert_refuses(self, credential_scan)
            self.assertIn("'api/'", message)

    def test_prefix_wholly_absent_from_discovery_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "app").mkdir()
            (root / "app" / "real.ts").write_text("const x = 1;\n")
            (root / "docs").mkdir()
            (root / "docs" / "real.md").write_text("# hello\n")
            rel_paths = ["app/real.ts", "docs/real.md"]
            credential_scan = fake_credential_scan(root, rel_paths)

            message = assert_refuses(self, credential_scan)
            self.assertIn("zero files were discovered under 'api/'", message)

    def test_prefix_severely_narrowed_below_coverage_ratio_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rel_paths = full_coverage_tree(root)
            excluded = {"node/real1.txt", "node/real2.txt"}
            for n in range(1, 20):
                rel = f"node/extra{n}.py"
                (root / rel).write_text("pass\n")
                rel_paths.append(rel)
                excluded.add(rel)
            (root / "node" / "extra0.py").write_text("pass\n")
            rel_paths.append("node/extra0.py")
            credential_scan = fake_credential_scan(root, rel_paths, excluded=excluded)

            message = assert_refuses(self, credential_scan)
            self.assertIn("only 1/22 scannable files discovered under 'node/'", message)


class TestCoverageDenominatorIsScannableFiles(unittest.TestCase):
    def test_mostly_binary_group_with_every_text_file_scanned_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shots = write_screenshots(root, "docs/", 20)
            rel_paths = full_coverage_tree(root, extra_rel_paths=shots)
            credential_scan = fake_credential_scan(root, rel_paths)

            returned_root, findings, _ = scan_secrets.scan(credential_scan)

            self.assertEqual(returned_root, root)
            self.assertEqual(findings, [])

    def test_over_broad_exclusion_of_real_text_files_still_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shots = write_screenshots(root, "docs/", 20)
            prose = write_prose(root, "docs/", 20)
            rel_paths = full_coverage_tree(root, extra_rel_paths=shots + prose)
            credential_scan = fake_credential_scan(root, rel_paths, excluded=set(prose))

            message = assert_refuses(self, credential_scan)
            self.assertIn("only 2/22 scannable files discovered under 'docs/'", message)

    def test_paths_discovered_but_absent_from_disk_still_exit_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            present = write_prose(root, "docs/", 8)
            absent = [rel.replace("page", "gone") for rel in write_prose(root, "docs/", 12, on_disk=False)]
            rel_paths = full_coverage_tree(root, extra_rel_paths=present + absent)
            credential_scan = fake_credential_scan(root, rel_paths)

            message = assert_refuses(self, credential_scan)
            self.assertIn("only 10/22 scannable files discovered under 'docs/'", message)

    def test_binary_sniff_regression_misreading_text_as_binary_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rel_paths = full_coverage_tree(root)

            def regressed_read(full_path):
                if full_path.name == "real2.txt":
                    return None
                return full_path.read_text()

            credential_scan = fake_credential_scan(root, rel_paths, read_text=regressed_read)

            message = assert_refuses(self, credential_scan)
            self.assertIn("read as BINARY content", message)
            self.assertIn("8/17", message)

    def test_group_whose_every_discovered_file_is_binary_exits_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rel_paths = full_coverage_tree(root)
            for rel in ("docs/real1.txt", "docs/real2.txt"):
                (root / rel).unlink()
                rel_paths.remove(rel)
            rel_paths.extend(write_screenshots(root, "docs/", 20))
            credential_scan = fake_credential_scan(root, rel_paths)

            message = assert_refuses(self, credential_scan)
            self.assertIn("all 20 file(s) discovered under 'docs/' read as binary content", message)


if __name__ == "__main__":
    unittest.main()
