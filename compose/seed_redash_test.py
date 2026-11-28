import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from seed_redash_groups import SERVICE_GROUP_PERMISSIONS, group_refusal  # noqa: E402

BUILTIN = "builtin"
REGULAR = "regular"


class TestGroupRefusal(unittest.TestCase):
    def test_a_builtin_group_is_refused(self):
        refusal = group_refusal([BUILTIN], "admin", BUILTIN)

        self.assertIsNotNone(refusal)
        self.assertIn("BUILTIN", refusal)
        self.assertIn("VEODYN_SERVICE_GROUP", refusal)

    def test_the_builtin_default_group_is_refused_too(self):
        refusal = group_refusal([BUILTIN], "default", BUILTIN)

        self.assertIsNotNone(refusal)
        self.assertIn("BUILTIN", refusal)

    def test_a_duplicated_name_is_refused_rather_than_resolved(self):
        refusal = group_refusal([REGULAR, REGULAR], "veodyn-service", BUILTIN)

        self.assertIsNotNone(refusal)
        self.assertIn("2 groups", refusal)

    def test_a_duplicated_name_is_refused_before_the_builtin_check(self):
        refusal = group_refusal([REGULAR, BUILTIN], "admin", BUILTIN)

        self.assertIn("2 groups", refusal)

    def test_one_regular_group_is_allowed(self):
        self.assertIsNone(group_refusal([REGULAR], "veodyn-service", BUILTIN))

    def test_no_match_is_allowed_because_that_is_the_create_path(self):
        self.assertIsNone(group_refusal([], "veodyn-service", BUILTIN))

    def test_every_refusal_says_what_to_do_about_it(self):
        for match_types, name in (([BUILTIN], "admin"), ([REGULAR, REGULAR], "veodyn-service")):
            with self.subTest(name=name):
                refusal = group_refusal(match_types, name, BUILTIN)

                self.assertIn("VEODYN_SERVICE_GROUP", refusal)
                self.assertIn("seed again", refusal)


class TestServicePermissions(unittest.TestCase):
    def test_the_permission_list_is_sorted_and_holds_no_admin_right(self):
        self.assertEqual(SERVICE_GROUP_PERMISSIONS, sorted(SERVICE_GROUP_PERMISSIONS))
        self.assertNotIn("admin", SERVICE_GROUP_PERMISSIONS)
        self.assertNotIn("super_admin", SERVICE_GROUP_PERMISSIONS)


if __name__ == "__main__":
    unittest.main()
