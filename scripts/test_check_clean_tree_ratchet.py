import io
import unittest
from contextlib import redirect_stdout

from clean_tree_test_support import BUCKETS, PLANTABLE, TERMS
from clean_tree_test_support import baseline, gate, manifest, report, writer


class TestRatchet(unittest.TestCase):
    def test_a_planted_term_in_an_undeclared_path_fails_the_verdict(self):
        counts = {"src/thing.ts": 1}
        sites = {"src/thing.ts": [(3, "t2")]}
        _r, new, grew, stale, _improved, _swapped = gate.classify(
            counts, sites, manifest, (("src/other.ts", 1, ((2, 1),)),)
        )

        self.assertEqual(new, [("src/thing.ts", 1)])
        self.assertEqual(grew, [])
        self.assertIn(("src/other.ts", "baseline records 1 but the path now matches nothing"), stale)

    def test_the_report_names_the_file_and_the_term_index_but_not_the_value(self):
        buffer = io.StringIO()
        findings = ([("src/thing.ts", 1)], [], [], [], [], [], [])
        with redirect_stdout(buffer):
            failed = report.print_failures(
                findings, {"src/thing.ts": [(4, "t7")]}, BUCKETS
            )
        output = buffer.getvalue()

        self.assertTrue(failed)
        self.assertIn("src/thing.ts:4", output)
        self.assertIn("term #7", output)
        self.assertNotIn(PLANTABLE, output)

    def test_growth_over_the_recorded_count_fails(self):
        sites = {"src/thing.ts": [(1, "t2"), (5, "t2"), (9, "t2")]}
        _r, new, grew, _stale, improved, swapped = gate.classify(
            {"src/thing.ts": 3}, sites, manifest, (("src/thing.ts", 2, ((2, 2),)),)
        )

        self.assertEqual(new, [])
        self.assertEqual(grew, [("src/thing.ts", 2, 3)])
        self.assertEqual(improved, [])
        self.assertEqual(swapped, [])

    def test_a_decrease_is_reported_but_does_not_fail(self):
        sites = {"src/thing.ts": [(1, "t2")]}
        _r, new, grew, _stale, improved, swapped = gate.classify(
            {"src/thing.ts": 1}, sites, manifest, (("src/thing.ts", 2, ((2, 2),)),)
        )

        self.assertEqual((new, grew, swapped), ([], [], []))
        self.assertEqual(improved, [("src/thing.ts", 2, 1)])

    def test_a_swap_that_nets_zero_fails(self):
        sites = {"src/thing.ts": [(1, "t2"), (5, "t2"), (40, "t9")]}
        _r, new, grew, _stale, improved, swapped = gate.classify(
            {"src/thing.ts": 3}, sites, manifest, (("src/thing.ts", 3, ((2, 3),)),)
        )

        self.assertEqual((new, grew, improved), ([], [], []))
        self.assertEqual(swapped, [("src/thing.ts", 9, 0, 1, 3, 3)])

    def test_a_swap_hiding_under_a_FALLING_total_fails_too(self):
        sites = {"src/thing.ts": [(1, "t2"), (5, "t2"), (40, "t9")]}
        _r, _new, _grew, _stale, improved, swapped = gate.classify(
            {"src/thing.ts": 3}, sites, manifest, (("src/thing.ts", 4, ((2, 4),)),)
        )

        self.assertEqual(improved, [("src/thing.ts", 4, 3)])
        self.assertEqual(swapped, [("src/thing.ts", 9, 0, 1, 4, 3)])

    def test_the_same_terms_at_different_lines_are_not_a_swap(self):
        sites = {"src/thing.ts": [(80, "t2"), (91, "t2")]}
        _r, new, grew, _stale, improved, swapped = gate.classify(
            {"src/thing.ts": 2}, sites, manifest, (("src/thing.ts", 2, ((2, 2),)),)
        )

        self.assertEqual((new, grew, improved, swapped), ([], [], [], []))

    def test_the_swap_report_names_the_index_and_both_totals_but_no_value(self):
        buffer = io.StringIO()
        findings = ([], [], [], [("src/thing.ts", 9, 0, 1, 3, 3)], [], [], [])
        with redirect_stdout(buffer):
            failed = report.print_failures(
                findings, {"src/thing.ts": [(40, "t9")]}, BUCKETS
            )
        output = buffer.getvalue()

        self.assertTrue(failed)
        self.assertIn("identity term #9", output)
        self.assertIn("3 to 3", output)
        self.assertNotIn(PLANTABLE, output)


class _PreviousBaseline:
    TERM_FINGERPRINT = "0000000000000000"
    BASELINE = (("src/thing.ts", 2, ((2, 2),)),)

    def __init__(self, term_count):
        if term_count is not None:
            self.TERM_COUNT = term_count


class TestRegenerationRefusesAShrinkingHarvest(unittest.TestCase):
    def _refused(self, previous, term_count, allow_shrink=False):
        buffer = io.StringIO()
        with redirect_stdout(buffer):
            refused = writer.regeneration_is_refused(previous, term_count, 40, allow_shrink)
        return refused, buffer.getvalue()

    def test_a_smaller_harvest_refuses_the_write(self):
        refused, _out = self._refused(_PreviousBaseline(25), 15)

        self.assertTrue(refused)

    def test_one_term_fewer_is_enough_to_refuse(self):
        refused, _out = self._refused(_PreviousBaseline(25), 24)

        self.assertTrue(refused)

    def test_an_equal_or_larger_harvest_writes(self):
        for term_count in (25, 26):
            with self.subTest(term_count=term_count):
                refused, _out = self._refused(_PreviousBaseline(25), term_count)

                self.assertFalse(refused)

    def test_the_override_writes_and_says_so(self):
        refused, output = self._refused(_PreviousBaseline(25), 15, allow_shrink=True)

        self.assertFalse(refused)
        self.assertIn("SHRANK", output)
        self.assertIn("--accept-fewer-terms", output)

    def test_a_first_baseline_writes_rather_than_refusing(self):
        refused, output = self._refused(None, 25)

        self.assertFalse(refused)
        self.assertIn("no previous baseline", output)

    def test_a_previous_baseline_without_a_term_count_writes_and_says_it_cannot_compare(self):
        refused, output = self._refused(_PreviousBaseline(None), 15)

        self.assertFalse(refused)
        self.assertIn("no TERM_COUNT", output)

    def test_the_committed_baseline_records_the_count_it_was_written_from(self):
        self.assertEqual(baseline.TERM_COUNT, len(TERMS))


if __name__ == "__main__":
    unittest.main()
