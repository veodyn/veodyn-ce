from redash.models import Group, db
from tests import BaseTestCase


class TestUserPermissionsOrgScope(BaseTestCase):
    def test_a_foreign_group_grants_nothing(self):
        other_org = self.factory.create_org()
        foreign_admin_group = self.factory.create_group(
            org=other_org,
            name="admin next door",
            permissions=Group.ADMIN_PERMISSIONS,
        )
        db.session.commit()

        user = self.factory.create_user(group_ids=[self.factory.default_group.id, foreign_admin_group.id])
        db.session.commit()

        self.assertNotIn("admin", user.permissions)
        self.assertNotIn("super_admin", user.permissions)
        self.assertFalse(user.has_permission("admin"))

    def test_the_users_own_groups_still_resolve(self):
        own_group = self.factory.create_group(name="reporting", permissions=["list_users", "no_export_data"])
        db.session.commit()

        user = self.factory.create_user(group_ids=[self.factory.default_group.id, own_group.id])
        db.session.commit()

        self.assertEqual(
            set(user.permissions),
            set(self.factory.default_group.permissions) | {"list_users", "no_export_data"},
        )

    def test_a_foreign_group_is_dropped_without_touching_the_others(self):
        other_org = self.factory.create_org()
        foreign_group = self.factory.create_group(org=other_org, name="theirs", permissions=["admin"])
        own_group = self.factory.create_group(name="ours", permissions=["list_users"])
        db.session.commit()

        user = self.factory.create_user(group_ids=[self.factory.default_group.id, foreign_group.id, own_group.id])
        db.session.commit()

        self.assertIn("list_users", user.permissions)
        self.assertNotIn("admin", user.permissions)
