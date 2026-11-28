from redash.models import Group, User, db
from tests.handlers.test_super_admin_escalation import SuperAdminEscalationTestCase


class TestSuperAdminIsNotReachableThroughRename(SuperAdminEscalationTestCase):
    def rename(self, group, name, user):
        return self.make_request(
            "post",
            "/api/groups/{}".format(group.id),
            user=user,
            data={"name": name, "permissions": list(group.permissions)},
        )

    def test_refuses_an_admin_renaming_a_group_that_carries_super_admin(self):
        admin, _ = self.create_admin_only_user()
        target = self.factory.create_group(name="SuperOps", permissions=["view_query", "super_admin"])
        db.session.commit()

        response = self.rename(target, "Engineering", user=admin)

        self.assertEqual(response.status_code, 403)
        db.session.rollback()
        self.assertEqual("SuperOps", Group.query.get(target.id).name)

    def test_an_admin_cannot_reach_a_super_admin_endpoint_by_renaming_a_group(self):
        admin, admin_group = self.create_admin_only_user()
        admin_group.name = "Analysts"
        target = self.factory.create_group(name="SuperOps", permissions=["view_query", "super_admin"])
        self.factory.create_group(name="Engineering", permissions=["view_query"])
        db.session.commit()
        assertion = ["Analysts", "Engineering"]

        self.assertEqual(self.status_code_for_super_admin_endpoint(admin), 403)

        rename = self.rename(target, "Engineering", user=admin)
        db.session.rollback()

        User.query.get(admin.id).update_group_assignments(assertion)

        self.assertNotIn("super_admin", User.query.get(admin.id).permissions)
        self.assertEqual(self.status_code_for_super_admin_endpoint(admin), 403)
        self.assertEqual(rename.status_code, 403)

    def test_refuses_an_admin_renaming_the_group_a_super_admin_assertion_resolves(self):
        admin, _ = self.create_admin_only_user()
        target = self.factory.create_group(name="SuperOps", permissions=["view_query", "super_admin"])
        db.session.commit()

        self.assertEqual(self.rename(target, "Retired", user=admin).status_code, 403)
        db.session.rollback()
        self.assertEqual("SuperOps", Group.query.get(target.id).name)

    def test_lets_an_admin_rename_an_ordinary_group(self):
        admin, _ = self.create_admin_only_user()
        ordinary = self.factory.create_group(name="Engineering", permissions=["view_query"])
        db.session.commit()

        response = self.rename(ordinary, "Platform", user=admin)

        self.assertEqual(response.status_code, 200)
        self.assertEqual("Platform", Group.query.get(ordinary.id).name)

    def test_lets_an_admin_re_save_a_super_admin_group_under_its_own_name(self):
        admin, _ = self.create_admin_only_user()
        target = self.factory.create_group(name="SuperOps", permissions=["view_query", "super_admin"])
        db.session.commit()

        response = self.rename(target, "SuperOps", user=admin)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(["view_query", "super_admin"], Group.query.get(target.id).permissions)

    def test_lets_a_super_admin_rename_a_group_that_carries_super_admin(self):
        target = self.factory.create_group(name="SuperOps", permissions=["view_query", "super_admin"])
        db.session.commit()

        response = self.rename(target, "Engineering", user=self.factory.create_admin())

        self.assertEqual(response.status_code, 200)
        self.assertEqual("Engineering", Group.query.get(target.id).name)
