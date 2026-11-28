from redash import permissions
from redash.models import Group, User, db
from tests import BaseTestCase


class SamlAssignmentTestCase(BaseTestCase):
    def login_with(self, user, group_names):
        user_id = user.id
        User.query.get(user_id).update_group_assignments(group_names)
        return User.query.get(user_id)

    def enabled_admin_count(self):
        return (
            Group.members(self.factory.admin_group.id)
            .filter(User.disabled_at.is_(None), User.org_id == self.factory.org.id)
            .count()
        )


class TestAnAssertionCannotRevokeABuiltinGroup(SamlAssignmentTestCase):
    def test_an_admin_the_assertion_names_keeps_the_builtin_admin_group(self):
        admin = self.factory.create_admin()
        db.session.commit()
        self.assertIn(self.factory.admin_group.id, admin.group_ids)

        after = self.login_with(admin, ["admin"])

        self.assertIn(self.factory.admin_group.id, after.group_ids)
        self.assertIn("super_admin", after.permissions)

    def test_an_admin_the_assertion_does_not_name_keeps_the_builtin_admin_group(self):
        admin = self.factory.create_admin()
        engineering = self.factory.create_group(name="Engineering")
        db.session.commit()

        after = self.login_with(admin, ["Engineering"])

        self.assertIn(self.factory.admin_group.id, after.group_ids)
        self.assertIn(engineering.id, after.group_ids)
        self.assertIn("super_admin", after.permissions)

    def test_a_login_never_leaves_the_organization_with_fewer_admins(self):
        sole_admin = self.factory.create_admin()
        db.session.commit()
        before = self.enabled_admin_count()

        self.login_with(sole_admin, ["Engineering", "admin", "whatever"])

        self.assertEqual(1, before)
        self.assertEqual(before, self.enabled_admin_count())

    def test_the_default_group_survives_alongside_a_kept_builtin(self):
        admin = self.factory.create_admin()
        db.session.commit()

        after = self.login_with(admin, [])

        self.assertIn(self.factory.default_group.id, after.group_ids)
        self.assertIn(self.factory.admin_group.id, after.group_ids)

    def test_a_kept_group_is_not_recorded_twice(self):
        admin = self.factory.create_admin()
        db.session.commit()

        after = self.login_with(admin, ["admin"])

        self.assertEqual(sorted(set(after.group_ids)), sorted(after.group_ids))

    def test_a_regular_group_the_assertion_stops_naming_is_still_removed(self):
        engineering = self.factory.create_group(name="Engineering")
        support = self.factory.create_group(name="Support")
        user = self.factory.create_user()
        db.session.commit()

        self.login_with(user, ["Engineering"])
        after = self.login_with(user, ["Support"])

        self.assertIn(support.id, after.group_ids)
        self.assertNotIn(engineering.id, after.group_ids)

    def test_a_builtin_group_of_another_organization_is_not_kept(self):
        other_org = self.factory.create_org()
        db.session.commit()
        user = self.factory.create_user()
        user.group_ids = list(user.group_ids) + [other_org.admin_group.id]
        db.session.add(user)
        db.session.commit()

        after = self.login_with(user, [])

        self.assertNotIn(other_org.admin_group.id, after.group_ids)


class TestAnAssertionCannotGrantABuiltinGroup(SamlAssignmentTestCase):
    def test_a_user_outside_the_builtin_admin_group_is_not_added_by_name(self):
        user = self.factory.create_user()
        db.session.commit()

        after = self.login_with(user, ["admin"])

        self.assertNotIn(self.factory.admin_group.id, after.group_ids)
        self.assertNotIn("super_admin", after.permissions)
        self.assertEqual([self.factory.default_group.id], after.group_ids)

    def test_naming_every_builtin_group_adds_nothing(self):
        user = self.factory.create_user()
        db.session.commit()

        after = self.login_with(user, ["admin", "default"])

        self.assertEqual([self.factory.default_group.id], after.group_ids)

    def test_a_regular_group_that_shares_a_builtin_name_still_resolves(self):
        theirs = self.factory.create_group(name="admin")
        user = self.factory.create_user()
        db.session.commit()

        self.assertEqual([theirs.id], [g.id for g in Group.find_by_name(self.factory.org, ["admin"])])

        after = self.login_with(user, ["admin"])

        self.assertIn(theirs.id, after.group_ids)
        self.assertNotIn(self.factory.admin_group.id, after.group_ids)
        self.assertNotIn("super_admin", after.permissions)


class TestAnAssertionCannotEmptyTheAdmins(SamlAssignmentTestCase):
    def admin_carrying_group(self, name="Engineering"):
        group = self.factory.create_group(name=name, permissions=Group.DEFAULT_PERMISSIONS + ["admin"])
        db.session.commit()
        return group

    def enabled_admins(self):
        return permissions.enabled_admin_count(self.factory.org)

    def test_a_sole_admin_keeps_the_regular_group_the_assertion_dropped(self):
        engineering = self.admin_carrying_group()
        sole_admin = self.factory.create_user(group_ids=[self.factory.default_group.id, engineering.id])
        db.session.commit()
        self.assertEqual(1, self.enabled_admins())

        after = self.login_with(sole_admin, [])

        self.assertIn(engineering.id, after.group_ids)
        self.assertIn("admin", after.permissions)
        self.assertEqual(1, self.enabled_admins())

    def test_the_login_still_applies_the_groups_the_assertion_does_name(self):
        engineering = self.admin_carrying_group()
        support = self.factory.create_group(name="Support")
        sole_admin = self.factory.create_user(group_ids=[self.factory.default_group.id, engineering.id])
        db.session.commit()

        after = self.login_with(sole_admin, ["Support"])

        self.assertIn(support.id, after.group_ids)
        self.assertIn(engineering.id, after.group_ids)
        self.assertIn(self.factory.default_group.id, after.group_ids)

    def test_a_group_that_does_not_carry_admin_is_still_removed(self):
        engineering = self.admin_carrying_group()
        support = self.factory.create_group(name="Support")
        sole_admin = self.factory.create_user(group_ids=[self.factory.default_group.id, engineering.id, support.id])
        db.session.commit()

        after = self.login_with(sole_admin, [])

        self.assertIn(engineering.id, after.group_ids)
        self.assertNotIn(support.id, after.group_ids)

    def test_the_removal_proceeds_when_another_enabled_admin_remains(self):
        engineering = self.admin_carrying_group()
        leaving = self.factory.create_user(group_ids=[self.factory.default_group.id, engineering.id])
        self.factory.create_admin()
        db.session.commit()
        self.assertEqual(2, self.enabled_admins())

        after = self.login_with(leaving, [])

        self.assertNotIn(engineering.id, after.group_ids)
        self.assertNotIn("admin", after.permissions)
        self.assertEqual(1, self.enabled_admins())

    def test_a_disabled_second_admin_does_not_authorize_the_removal(self):
        engineering = self.admin_carrying_group()
        sole_admin = self.factory.create_user(group_ids=[self.factory.default_group.id, engineering.id])
        disabled = self.factory.create_user(group_ids=[self.factory.default_group.id, engineering.id])
        disabled.disable()
        db.session.commit()
        self.assertEqual(1, self.enabled_admins())

        after = self.login_with(sole_admin, [])

        self.assertIn(engineering.id, after.group_ids)
        self.assertEqual(1, self.enabled_admins())

    def test_a_login_by_somebody_who_is_not_an_admin_is_untouched(self):
        self.admin_carrying_group()
        self.factory.create_admin()
        user = self.factory.create_user()
        db.session.commit()

        after = self.login_with(user, [])

        self.assertEqual([self.factory.default_group.id], after.group_ids)
        self.assertNotIn("admin", after.permissions)

    def test_an_organization_already_without_admins_still_logs_people_in(self):
        support = self.factory.create_group(name="Support")
        user = self.factory.create_user(group_ids=[self.factory.default_group.id, support.id])
        db.session.commit()
        self.assertEqual(0, self.enabled_admins())

        after = self.login_with(user, [])

        self.assertNotIn(support.id, after.group_ids)
        self.assertIn(self.factory.default_group.id, after.group_ids)
