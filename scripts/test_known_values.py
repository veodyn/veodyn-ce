import base64
import gzip
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from known_values_test_support import SCRIPTS, fingerprint_file, git_repo, load_script

known_values = load_script("known_values", "known_values.py")
known_values_git = load_script("known_values_git", "known_values_git.py")

SYNTHETIC = "synthetic-fixture-value-0001"
SYNTHETIC_WORD = "zebrafixturequiltsynthetic"
CLI = SCRIPTS / "scan-known-values.py"


def run_cli(*args, cwd, stdin=None, env_path=None):
    env = dict(os.environ)
    env.pop(known_values.ENV_VAR, None)
    if env_path is not None:
        env[known_values.ENV_VAR] = str(env_path)
    return subprocess.run(
        [sys.executable, str(CLI), *args],
        cwd=str(cwd),
        input=stdin,
        capture_output=True,
        text=True,
        env=env,
    )


class MatcherFindsKnownValues(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.path = fingerprint_file(self.tmp, [("fixture/SYNTHETIC_KEY", SYNTHETIC), ("fixture/WORD_KEY", SYNTHETIC_WORD)])
        self.matcher = known_values.Matcher(known_values.load(self.path))

    def labels(self, text):
        return [label for _line, label in self.matcher.scan_bytes(text.encode())]

    def test_positive_control_matches_a_bare_token(self):
        self.assertEqual(self.labels(f"value {SYNTHETIC}\n"), ["fixture/SYNTHETIC_KEY"])

    def test_alphabetic_value_in_prose_is_caught(self):
        prose = f"For example the word {SYNTHETIC_WORD}, typed as a password, passes.\n"
        self.assertEqual(self.labels(prose), ["fixture/WORD_KEY"])

    def test_value_inside_a_connection_url_is_caught(self):
        url = f"postgresql://postgres:{SYNTHETIC_WORD}@db.internal.example:5432/app\n"
        self.assertEqual(self.labels(url), ["fixture/WORD_KEY"])

    def test_value_glued_between_other_characters_is_caught(self):
        self.assertEqual(self.labels(f"x=abc{SYNTHETIC}xyz\n"), ["fixture/SYNTHETIC_KEY"])

    def test_reports_the_line_number(self):
        found = self.matcher.scan_bytes(f"one\ntwo\nthree {SYNTHETIC}\n".encode())
        self.assertEqual(found, [(3, "fixture/SYNTHETIC_KEY")])

    def test_unrelated_text_is_clean(self):
        self.assertEqual(self.labels("synthetic-fixture-value-0002 and zebrafixture quilt\n"), [])

    def test_fingerprint_file_holds_no_plaintext(self):
        raw = self.path.read_text()
        self.assertNotIn(SYNTHETIC, raw)
        self.assertNotIn(SYNTHETIC_WORD, raw)

    def test_fingerprint_file_is_owner_only(self):
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)

    def test_salt_differs_between_builds(self):
        other = fingerprint_file(self.tmp / "b", [("fixture/SYNTHETIC_KEY", SYNTHETIC)])
        self.assertNotEqual(json.loads(self.path.read_text())["salt"], json.loads(other.read_text())["salt"])

    def test_lengths_are_recorded(self):
        doc = json.loads(self.path.read_text())
        self.assertIn(len(SYNTHETIC), doc["lengths"])
        self.assertIn(len(SYNTHETIC_WORD), doc["lengths"])

    def test_compressed_base64_form_loads(self):
        packed = base64.b64encode(gzip.compress(self.path.read_bytes())).decode()
        packed_path = self.tmp / "packed"
        packed_path.write_text(packed)
        matcher = known_values.Matcher(known_values.load(packed_path))
        self.assertEqual(len(matcher.scan_bytes(SYNTHETIC.encode())), 1)

    def test_missing_file_raises(self):
        with self.assertRaises(known_values.FingerprintsUnavailable):
            known_values.load(self.tmp / "absent.json")


class CommandLine(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.fp = fingerprint_file(self.tmp / "fp", [("fixture/SYNTHETIC_KEY", SYNTHETIC)])
        self.repo = git_repo(self.tmp / "repo", {"docs/a.md": f"intro\nsee {SYNTHETIC} here\n", "b.txt": "clean\n"})

    def test_tree_scan_fails_and_prints_location_and_label_only(self):
        result = run_cli("--fingerprints", str(self.fp), cwd=self.repo)
        self.assertEqual(result.returncode, 1)
        self.assertIn("docs/a.md:2 fixture/SYNTHETIC_KEY", result.stdout)
        self.assertNotIn(SYNTHETIC, result.stdout + result.stderr)

    def test_tree_scan_reads_the_environment_variable(self):
        result = run_cli(cwd=self.repo, env_path=self.fp)
        self.assertEqual(result.returncode, 1)

    def test_clean_tree_passes(self):
        clean = git_repo(self.tmp / "clean", {"a.txt": "nothing to see\n"})
        result = run_cli("--fingerprints", str(self.fp), cwd=clean)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_missing_fingerprints_refuse_rather_than_pass(self):
        result = run_cli("--fingerprints", str(self.tmp / "absent.json"), cwd=self.repo)
        self.assertEqual(result.returncode, 2)

    def test_git_log_mode_reports_commit_and_path_for_added_lines(self):
        log = subprocess.run(
            ["git", "-C", str(self.repo), "log", "-p", "--all", "--no-color"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        sha = subprocess.run(
            ["git", "-C", str(self.repo), "rev-parse", "HEAD"], capture_output=True, text=True, check=True
        ).stdout.strip()
        result = run_cli("--fingerprints", str(self.fp), "--git-log", cwd=self.repo, stdin=log)
        self.assertEqual(result.returncode, 1)
        self.assertIn(f"{sha} docs/a.md:2 fixture/SYNTHETIC_KEY", result.stdout)
        self.assertNotIn(SYNTHETIC, result.stdout + result.stderr)


class GitLogParsing(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        self.matcher = known_values.Matcher(known_values.load(fingerprint_file(tmp, [("fixture/K", SYNTHETIC)])))

    def scan(self, text):
        return list(known_values_git.scan_git_log(self.matcher, text.encode().splitlines(keepends=True)))

    def test_removed_and_context_lines_are_not_reported(self):
        log = (
            "commit " + "a" * 40 + "\n\n    subject\n\n"
            "diff --git a/f.py b/f.py\n--- a/f.py\n+++ b/f.py\n@@ -1,2 +1,2 @@\n"
            f" keep {SYNTHETIC}\n-gone {SYNTHETIC}\n+fresh line\n"
        )
        self.assertEqual(self.scan(log), [])

    def test_added_line_number_follows_the_hunk_header(self):
        log = (
            "commit " + "b" * 40 + "\n\n    subject\n\n"
            "diff --git a/f.py b/f.py\n--- a/f.py\n+++ b/f.py\n@@ -10,2 +20,3 @@\n"
            " context\n-old\n+new\n" + f"+has {SYNTHETIC}\n"
        )
        self.assertEqual(self.scan(log), [("b" * 40, "f.py", 22, "fixture/K")])

    def test_commit_message_lines_are_scanned(self):
        log = "commit " + "c" * 40 + "\nAuthor: x\n\n" + f"    mentions {SYNTHETIC}\n"
        self.assertEqual(self.scan(log), [("c" * 40, known_values_git.MESSAGE, 1, "fixture/K")])

    def test_blobs_at_a_commit_are_scanned_before_anything_is_written(self):
        repo = git_repo(Path(tempfile.mkdtemp()) / "r", {"x.py": f"v = '{SYNTHETIC}'\n", "y.py": "ok\n"})
        found = known_values_git.scan_paths_at(self.matcher, repo, "HEAD", ["x.py", "y.py"])
        self.assertEqual(found, [("HEAD", "x.py", 1, "fixture/K")])


class WorktreeScanAtScale(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.fp = fingerprint_file(self.tmp / "fp", [("fixture/SYNTHETIC_KEY", SYNTHETIC)])
        self.matcher = known_values.Matcher(known_values.load(self.fp))
        self.cache = self.tmp / "cache.json"
        long_run, window = known_values_git.LONG_RUN, known_values_git.WINDOW
        known_values_git.LONG_RUN, known_values_git.WINDOW = 64, 16

        def restore():
            known_values_git.LONG_RUN, known_values_git.WINDOW = long_run, window

        self.addCleanup(restore)

    def scan(self, repo, **options):
        return known_values_git.scan_worktree(self.matcher, repo, **options)

    def test_a_value_straddling_two_windows_of_a_long_token_is_found_on_its_line(self):
        token = "A" * 70 + SYNTHETIC + "B" * 90
        repo = git_repo(self.tmp / "repo", {"big.txt": f"first\n{token}\nlast\n"})
        for jobs in (1, 3):
            self.assertEqual(self.scan(repo, jobs=jobs), [(None, "big.txt", 2, "fixture/SYNTHETIC_KEY")])

    def test_a_parallel_scan_reports_exactly_what_a_serial_scan_reports(self):
        files = {f"f{i}.txt": ("clean\n" * i) + (f"x{SYNTHETIC}y\n" if i % 3 == 0 else "") for i in range(12)}
        files["long.txt"] = "C" * 200 + SYNTHETIC + "\n" + "D" * 150 + "\n"
        repo = git_repo(self.tmp / "repo", files)
        serial = self.scan(repo, jobs=1)
        self.assertEqual(len(serial), 5)
        self.assertEqual(self.scan(repo, jobs=4), serial)

    def test_an_unchanged_clean_file_is_not_scanned_again(self):
        repo = git_repo(self.tmp / "repo", {"a.txt": "clean\n", "b.txt": "also clean\n"})
        self.assertEqual(self.scan(repo, cache_path=self.cache), [])

        class Refusing(known_values.Matcher):
            def scan_bytes(self, data):
                raise AssertionError("a cached clean file was scanned again")

        refusing = Refusing(known_values.load(self.fp))
        self.assertEqual(known_values_git.scan_worktree(refusing, repo, cache_path=self.cache), [])

    def test_a_file_with_a_finding_is_never_cached(self):
        repo = git_repo(self.tmp / "repo", {"a.txt": f"{SYNTHETIC}\n"})
        expected = [(None, "a.txt", 1, "fixture/SYNTHETIC_KEY")]
        self.assertEqual(self.scan(repo, cache_path=self.cache), expected)
        self.assertEqual(self.scan(repo, cache_path=self.cache), expected)

    def test_a_cache_written_against_other_fingerprints_is_ignored(self):
        other = fingerprint_file(self.tmp / "other", [("fixture/OTHER", "unrelated-fixture-value-9999")])
        repo = git_repo(self.tmp / "repo", {"a.txt": f"{SYNTHETIC}\n"})
        other_matcher = known_values.Matcher(known_values.load(other))
        self.assertEqual(known_values_git.scan_worktree(other_matcher, repo, cache_path=self.cache), [])
        self.assertEqual(self.scan(repo, cache_path=self.cache), [(None, "a.txt", 1, "fixture/SYNTHETIC_KEY")])

    def test_the_cache_holds_content_digests_and_no_text(self):
        repo = git_repo(self.tmp / "repo", {"a.txt": "clean words here\n"})
        self.scan(repo, cache_path=self.cache)
        stored = self.cache.read_text()
        self.assertNotIn("clean words", stored)
        self.assertEqual(len(json.loads(stored)["clean"]), 1)

    def test_the_command_line_takes_a_cache_and_a_job_count(self):
        repo = git_repo(self.tmp / "repo", {"a.txt": f"see {SYNTHETIC}\n", "b.txt": "clean\n"})
        args = ("--fingerprints", str(self.fp), "--cache", str(self.cache), "--jobs", "2")
        result = run_cli(*args, cwd=repo)
        self.assertEqual(result.returncode, 1)
        self.assertIn("a.txt:1 fixture/SYNTHETIC_KEY", result.stdout)
        self.assertTrue(self.cache.is_file())


if __name__ == "__main__":
    unittest.main()
