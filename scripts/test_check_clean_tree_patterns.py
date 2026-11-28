import tempfile
import unittest
from pathlib import Path

from clean_tree_test_support import PLANTABLE
from clean_tree_test_support import gate, manifest, scan_repo


class TestPatternRules(unittest.TestCase):
    def test_tenant_email_fires_and_an_undeclared_site_is_fatal(self):
        with tempfile.TemporaryDirectory() as tmp:
            _counts, _sites, pattern_hits, _text, _names = scan_repo(
                Path(tmp), {"conf.py": f'OWNER = "ops@{PLANTABLE}.net"\n'}
            )

            self.assertIn(("conf.py", 1, "tenant-email"), pattern_hits)
            fatal, over, empty = gate.check_pattern_hits(pattern_hits, manifest)
            self.assertIn(("conf.py", 1, "tenant-email"), fatal)
            self.assertEqual(over, [])
            self.assertEqual(empty, [])

    def test_ci_token_clone_and_registry_namespace_fire(self):
        with tempfile.TemporaryDirectory() as tmp:
            _c, _s, pattern_hits, _text, _names = scan_repo(
                Path(tmp),
                {
                    "pipe.yml": "  - git clone https://gitlab-ci-token:${CI_JOB_TOKEN}@host/g/p.git\n"
                    '  IMAGE: "${CI_HARBOR_REGISTRY_HOST}/some-namespace/app"\n'
                },
            )

            self.assertEqual(
                sorted(rule for _p, _l, rule in pattern_hits), ["ci-token-clone", "registry-namespace"]
            )

    def test_the_shipped_manifest_declares_no_open_pattern_site(self):
        self.assertEqual(manifest.OPEN_PATTERN_SITES, ())


class _StubManifest:
    OPEN_PATTERN_SITES = (("conf/thing.yml", "registry-namespace", 2, "a declared site, for the test"),)


class TestDeclaredSites(unittest.TestCase):
    def test_a_declared_site_at_its_exact_count_is_not_a_finding(self):
        hits = [("conf/thing.yml", line, "registry-namespace") for line in (4, 9)]

        fatal, over, empty = gate.check_pattern_hits(hits, _StubManifest)

        self.assertEqual((fatal, over, empty), ([], [], []))

    def test_a_declared_site_that_gains_one_more_occurrence_fails(self):
        hits = [("conf/thing.yml", line, "registry-namespace") for line in (4, 9, 14)]

        _fatal, over, _empty = gate.check_pattern_hits(hits, _StubManifest)

        self.assertIn(("conf/thing.yml", "registry-namespace", 2, 3), over)

    def test_a_declared_site_that_matches_nothing_fails_as_stale(self):
        _fatal, _over, empty = gate.check_pattern_hits([], _StubManifest)

        self.assertEqual(empty, [("conf/thing.yml", "registry-namespace")])


if __name__ == "__main__":
    unittest.main()
