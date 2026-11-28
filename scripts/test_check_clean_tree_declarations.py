import unittest

from clean_tree_test_support import BUCKETS, PLANTABLE, REPO_ROOT, TERMS
from clean_tree_test_support import baseline, declared_buckets, gate, manifest, report


class TestDeclarations(unittest.TestCase):
    def test_every_declared_path_exists(self):
        declared = [path for path, _reason in manifest.LOAD_BEARING]
        declared += [path for path, _rule, _count, _reason in manifest.OPEN_PATTERN_SITES]
        declared += [path for path, _symbol, _extraction, _reason in manifest.IDENTITY_TERM_SOURCES]
        for rel_path in declared:
            with self.subTest(rel_path=rel_path):
                self.assertTrue((REPO_ROOT / rel_path).is_file(), f"{rel_path} is declared but absent")

    def test_every_baseline_path_is_tracked(self):
        tracked = set(gate.git_tracked_paths(REPO_ROOT))
        for rel_path, _count, _per_term in baseline.BASELINE:
            with self.subTest(rel_path=rel_path):
                self.assertIn(rel_path, tracked)

    def test_every_declaration_states_a_reason(self):
        entries = list(manifest.LOAD_BEARING) + list(manifest.DEFERRED_PREFIXES) + list(manifest.NOT_CHECKED)
        entries += [(path, reason) for path, _rule, _count, reason in manifest.OPEN_PATTERN_SITES]
        entries += [(label, reason) for _sel, label, _status, reason in declared_buckets.OPEN_DECISION_BUCKETS]
        for subject, reason in entries:
            with self.subTest(subject=subject):
                self.assertTrue(subject)
                self.assertGreater(len(reason.strip()), 40, "a one-word reason is not a reason")

    def test_the_undecodable_file_gap_is_declared_rather_than_silent(self):
        subjects = " ".join(subject for subject, _reason in manifest.NOT_CHECKED).lower()
        reasons = " ".join(reason for _subject, reason in manifest.NOT_CHECKED)

        self.assertIn("utf-8", subjects)
        self.assertIn("FORBIDDEN_ON_SCREEN", reasons, "the declaration has to name what covers it")

    def test_no_load_bearing_path_is_also_in_the_baseline(self):
        recorded = {path for path, _count, _per_term in baseline.BASELINE}
        for path, _reason in manifest.LOAD_BEARING:
            self.assertNotIn(path, recorded)

    def test_a_load_bearing_declaration_that_matches_nothing_fails(self):
        reported, _new, _grew, stale, _improved, _swapped = gate.classify({}, {}, manifest, ())

        self.assertEqual(len(reported), len(manifest.LOAD_BEARING))
        self.assertEqual(len(stale), len(manifest.LOAD_BEARING))

    def test_the_bucket_catch_all_is_last_and_every_prefix_bucket_is_reachable(self):
        declared = declared_buckets.OPEN_DECISION_BUCKETS
        selectors = [selector for selector, _label, _status, _reason in declared]

        self.assertEqual(
            selectors[-1],
            (declared_buckets.BY_PREFIX, ""),
            "OPEN_DECISION_BUCKETS must end with a catch-all",
        )
        self.assertNotIn((declared_buckets.BY_PREFIX, ""), selectors[:-1])
        self.assertEqual(report.bucket_for("some/other/file.ts", BUCKETS)[0], declared[-1][1])
        for (kind, value), label, _status, _reason in declared[:-1]:
            if kind != declared_buckets.BY_PREFIX:
                continue
            with self.subTest(prefix=value):
                self.assertEqual(report.bucket_for(value, BUCKETS)[0], label)

    def test_every_bucket_carries_a_status_the_report_prints_under_a_heading(self):
        headings = {status for status, _heading in report.STATUS_HEADINGS}
        for _selector, label, status, _reason in declared_buckets.OPEN_DECISION_BUCKETS:
            with self.subTest(label=label):
                self.assertIn(status, headings)

    def test_every_baseline_row_lands_in_a_bucket_and_the_closed_one_is_not_empty(self):
        matched = set()
        for path, _count, _per_term in baseline.BASELINE:
            label, _status, _reason = report.bucket_for(path, BUCKETS)
            self.assertNotEqual(label, "ungrouped", f"{path} fell out of every bucket")
            matched.add(label)
        closed = {
            label
            for _matches, label, status, _reason, _where in BUCKETS
            if status == report.CLOSED
        }

        self.assertTrue(closed & matched, "no closed bucket selects anything in the baseline")

    def test_every_prefix_selector_names_a_path_that_exists(self):
        tracked = set(gate.git_tracked_paths(REPO_ROOT))
        for (kind, value), label, _status, _reason in declared_buckets.OPEN_DECISION_BUCKETS:
            if kind != declared_buckets.BY_PREFIX or not value:
                continue
            with self.subTest(label=label):
                self.assertTrue(
                    any(path == value or path.startswith(value) for path in tracked),
                    f"{label!r} selects prefix {value!r}, which matches no tracked file. "
                    "Either the path moved and the declaration did not, or the declaration "
                    "is describing something that is no longer here.",
                )

    def test_the_name_selector_needs_both_the_name_and_the_place(self):
        home = "node/redash/query_runner/"
        closed = report.bucket_for(f"{home}{PLANTABLE}.py", BUCKETS)
        beside_it = report.bucket_for(f"{home}test_{PLANTABLE}.py", BUCKETS)
        elsewhere = report.bucket_for(f"src/lib/{PLANTABLE}.ts", BUCKETS)

        self.assertEqual(closed[1], report.CLOSED)
        self.assertEqual(beside_it[0], closed[0], "a connector and its test belong in one bucket")
        self.assertNotEqual(elsewhere[0], closed[0])

    def test_a_dotted_qualifier_does_not_inherit_the_closed_verdict(self):
        home = "node/redash/query_runner/"
        for qualifier in ("private", "backup", "schema", "local", "old"):
            with self.subTest(qualifier=qualifier):
                label, status, _reason = report.bucket_for(
                    f"{home}{PLANTABLE}.{qualifier}.py", BUCKETS
                )
                self.assertNotEqual(
                    status,
                    report.CLOSED,
                    f"a .{qualifier}. file inherited the connector bucket's settled verdict",
                )
                self.assertNotEqual(label, "ungrouped", "it still has to land somewhere")
        self.assertEqual(report.bucket_for(f"{home}connector_base.py", BUCKETS)[1], report.OPEN)

    def test_an_unknown_bucket_selector_kind_cannot_pass_silently(self):
        with self.assertRaises(SystemExit) as raised:
            gate.compile_buckets(((("no-such-kind", "x"), "l", "open", "r"),), TERMS)

        self.assertEqual(raised.exception.code, 2)

    def test_the_hand_written_gate_files_name_no_harvested_term(self):
        combined, _rules = gate.build_matchers(TERMS, manifest)
        hand_written = tuple(
            path for path in manifest.SELF_REL_PATHS if not path.endswith("identity_baseline.py")
        ) + (
            "scripts/clean_tree_identity_buckets.py",
            "scripts/clean_tree_report.py",
            "scripts/clean_tree_harvest.py",
            "scripts/clean_tree_baseline_writer.py",
            "scripts/clean_tree_test_support.py",
            "scripts/test_check_clean_tree_declarations.py",
            "scripts/test_check_clean_tree_ratchet.py",
        )
        for rel_path in hand_written:
            with self.subTest(rel_path=rel_path):
                text = (REPO_ROOT / rel_path).read_text(encoding="utf-8")
                self.assertEqual([m.group() for m in combined.finditer(text)], [])

    def test_the_generated_baseline_names_terms_only_inside_tracked_paths(self):
        combined, _rules = gate.build_matchers(TERMS, manifest)
        text = (REPO_ROOT / "scripts/clean_tree_identity_baseline.py").read_text(encoding="utf-8")
        for rel_path, _count, _per_term in baseline.BASELINE:
            text = text.replace(rel_path, "")

        self.assertEqual([m.group() for m in combined.finditer(text)], [])


if __name__ == "__main__":
    unittest.main()
