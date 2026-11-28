from redash.models import Group, Organization, User, db
from tests.handlers.test_super_admin_escalation import SuperAdminEscalationTestCase

ATTACKER_CERT = "MIIC" + "QQ" * 40


def a_different_value(current):
    if isinstance(current, bool):
        return not current
    if isinstance(current, list):
        return list(current) + ["attacker.example"]
    return "{}attacker".format(current or "")


class OrganizationAuthSettingsTestCase(SuperAdminEscalationTestCase):
    def save(self, user, values):
        return self.make_request("post", "/api/settings/organization", user=user, data=values)

    def current_settings(self, user):
        return self.make_request("get", "/api/settings/organization", user=user).json["settings"]

    def auth_settings(self, user):
        return {k: v for k, v in self.current_settings(user).items() if k.startswith("auth_")}


class TestAuthSettingsAreSuperAdminOnly(OrganizationAuthSettingsTestCase):
    def test_refuses_a_plain_admin_a_change_to_any_auth_setting(self):
        admin, _ = self.create_admin_only_user()
        settings = self.auth_settings(admin)

        for expected in ["auth_saml_x509_cert", "auth_saml_sso_url", "auth_saml_type", "auth_saml_enabled"]:
            self.assertIn(expected, settings)

        for key, current in settings.items():
            with self.subTest(setting=key):
                response = self.save(admin, {key: a_different_value(current)})

                self.assertEqual(response.status_code, 403)
                db.session.rollback()
                self.assertEqual(current, self.current_settings(admin)[key])

    def test_lets_a_super_admin_change_an_auth_setting(self):
        super_admin = self.factory.create_admin()
        db.session.commit()

        response = self.save(super_admin, {"auth_saml_x509_cert": ATTACKER_CERT})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            ATTACKER_CERT, Organization.get_by_slug(self.factory.org.slug).get_setting("auth_saml_x509_cert")
        )

    def test_lets_a_plain_admin_change_an_ordinary_setting(self):
        admin, _ = self.create_admin_only_user()

        response = self.save(admin, {"date_format": "YYYY-MM-DD"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual("YYYY-MM-DD", Organization.get_by_slug(self.factory.org.slug).get_setting("date_format"))

    def test_lets_a_plain_admin_re_save_the_whole_settings_page(self):
        admin, _ = self.create_admin_only_user()
        values = dict(self.current_settings(admin))
        values["date_format"] = "YYYY-MM-DD"

        response = self.save(admin, values)

        self.assertEqual(response.status_code, 200)
        self.assertEqual("YYYY-MM-DD", Organization.get_by_slug(self.factory.org.slug).get_setting("date_format"))

    def test_refuses_a_plain_admin_an_auth_setting_riding_along_with_an_ordinary_one(self):
        admin, _ = self.create_admin_only_user()

        response = self.save(admin, {"date_format": "YYYY-MM-DD", "auth_saml_x509_cert": ATTACKER_CERT})

        self.assertEqual(response.status_code, 403)
        db.session.rollback()
        org = Organization.get_by_slug(self.factory.org.slug)
        self.assertNotEqual(ATTACKER_CERT, org.get_setting("auth_saml_x509_cert"))
        self.assertNotEqual("YYYY-MM-DD", org.get_setting("date_format"))

    def test_refuses_a_plain_admin_an_auth_setting_the_endpoint_does_not_know(self):
        admin, _ = self.create_admin_only_user()

        response = self.save(admin, {"auth_something_invented_later": "attacker"})

        self.assertEqual(response.status_code, 403)


class TestSuperAdminIsNotReachableThroughTheSamlTrustAnchor(OrganizationAuthSettingsTestCase):
    def test_a_plain_admin_cannot_install_their_own_identity_provider(self):
        admin, _ = self.create_admin_only_user()
        idp = {
            "auth_saml_enabled": True,
            "auth_saml_type": "static",
            "auth_saml_entity_id": "https://attacker.example/idp",
            "auth_saml_sso_url": "https://attacker.example/sso",
            "auth_saml_x509_cert": ATTACKER_CERT,
        }

        response = self.save(admin, idp)

        self.assertEqual(response.status_code, 403)
        db.session.rollback()
        org = Organization.get_by_slug(self.factory.org.slug)
        self.assertNotEqual(ATTACKER_CERT, org.get_setting("auth_saml_x509_cert"))
        self.assertFalse(org.get_setting("auth_saml_enabled"))

    def test_a_plain_admin_cannot_reach_a_super_admin_endpoint_through_saml(self):
        admin, admin_group = self.create_admin_only_user()
        admin_group.name = "Analysts"
        db.session.commit()
        assertion = ["Analysts", "admin"]

        self.assertEqual(self.status_code_for_super_admin_endpoint(admin), 403)
        self.assertIn("super_admin", Group.query.get(self.factory.admin_group.id).permissions)

        installed = self.save(
            admin,
            {
                "auth_saml_enabled": True,
                "auth_saml_type": "static",
                "auth_saml_sso_url": "https://attacker.example/sso",
                "auth_saml_x509_cert": ATTACKER_CERT,
            },
        )
        db.session.rollback()

        User.query.get(admin.id).update_group_assignments(assertion)

        self.assertNotIn("super_admin", User.query.get(admin.id).permissions)
        self.assertNotIn(self.factory.admin_group.id, User.query.get(admin.id).group_ids)
        self.assertEqual(self.status_code_for_super_admin_endpoint(admin), 403)
        self.assertEqual(installed.status_code, 403)


class TestFindByNameDoesNotResolveBuiltinGroups(SuperAdminEscalationTestCase):
    def test_does_not_resolve_a_builtin_group_by_name(self):
        self.assertEqual([], Group.find_by_name(self.factory.org, ["admin", "default"]))

    def test_still_resolves_a_regular_group_by_name(self):
        engineering = self.factory.create_group(name="Engineering")
        db.session.commit()

        self.assertEqual([engineering.id], [g.id for g in Group.find_by_name(self.factory.org, ["Engineering"])])

    def test_resolves_the_regular_group_that_shares_a_builtin_name(self):
        theirs = self.factory.create_group(name="admin")
        db.session.commit()

        self.assertEqual([theirs.id], [g.id for g in Group.find_by_name(self.factory.org, ["admin"])])

    def test_an_assertion_naming_admin_does_not_join_the_builtin_admin_group(self):
        user = self.factory.create_user()
        db.session.commit()

        user.update_group_assignments(["admin"])

        self.assertNotIn("super_admin", User.query.get(user.id).permissions)
        self.assertEqual([self.factory.default_group.id], User.query.get(user.id).group_ids)

    def test_an_assertion_still_assigns_the_regular_groups_it_names(self):
        engineering = self.factory.create_group(name="Engineering")
        user = self.factory.create_user()
        db.session.commit()

        user.update_group_assignments(["Engineering"])

        assigned = User.query.get(user.id).group_ids
        self.assertIn(engineering.id, assigned)
        self.assertIn(self.factory.default_group.id, assigned)
