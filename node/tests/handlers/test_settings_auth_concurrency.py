import threading
from unittest.mock import patch

from redash.handlers import settings as settings_handler
from redash.handlers.base import BaseResource
from redash.models import Organization, User, db
from redash.utils import json_dumps
from tests.handlers.test_group_privileges import GroupPrivilegeTestCase

PLAIN_ADMIN = "plain-admin"
SUPER_ADMIN = "super-admin"

PARK_SECONDS = 5

CERT_A = "MIIC" + "AA" * 40
CERT_B = "MIIC" + "BB" * 40
SETTING = "auth_saml_x509_cert"


class ConcurrentSettingsSaveTestCase(GroupPrivilegeTestCase):
    def setUp(self):
        super().setUp()
        self.admin, _ = self.create_admin_only_user()
        self.super_admin = self.factory.create_admin()
        self.factory.org.set_setting(SETTING, CERT_A)
        db.session.add(self.factory.org)
        db.session.commit()

        self.org_slug = self.factory.org.slug
        self.admin_id = self.admin.id
        self.super_admin_id = self.super_admin.id
        self.parked = threading.Event()
        self.finished = []
        self.outcomes = {}
        self.snapshot = self.settings_snapshot()

    def settings_snapshot(self):
        response = self.make_request("get", "/api/settings/organization", user=self.admin)

        self.assertEqual(200, response.status_code)
        self.assertEqual(CERT_A, response.json["settings"][SETTING])

        return dict(response.json["settings"])

    def client_for(self, user_id):
        client = self.app.test_client()
        with client.session_transaction() as session:
            session["_user_id"] = User.query.get(user_id).get_id()

        return client

    def save_request(self, user_id, values, marker):
        def body():
            response = self.client_for(user_id).post(
                "/{}/api/settings/organization".format(self.org_slug),
                data=json_dumps(values),
                content_type="application/json",
            )
            self.outcomes[marker] = response.status_code
            self.finished.append(marker)

        return body

    def park_the_plain_admin(self):
        if threading.current_thread().name != PLAIN_ADMIN or self.parked.is_set():
            return

        self.parked.set()
        threading.Event().wait(PARK_SECONDS)

    def run_staged(self, stale_body, rotation_body):
        errors = []

        def isolated(body):
            def run():
                with self.app.app_context():
                    try:
                        body()
                    except Exception as error:  # noqa: BLE001
                        errors.append(error)
                    finally:
                        db.session.rollback()
                        db.session.remove()

            return run

        stale = threading.Thread(target=isolated(stale_body), name=PLAIN_ADMIN)
        rotation = threading.Thread(target=isolated(rotation_body), name=SUPER_ADMIN)

        stale.start()
        self.assertTrue(self.parked.wait(timeout=60), "the stale save never reached its park")
        rotation.start()

        for thread in (stale, rotation):
            thread.join(timeout=120)
            self.assertFalse(thread.is_alive(), "a concurrent transaction never finished")

        if errors:
            raise errors[0]

    def rotation_request(self):
        return self.save_request(self.super_admin_id, {SETTING: CERT_B}, "rotation")

    def stale_request(self):
        return self.save_request(self.admin_id, self.snapshot, "stale")

    def stored_cert(self):
        db.session.remove()

        return Organization.get_by_slug(self.org_slug).get_setting(SETTING)


class TestAStaleSaveCannotRevertAConcurrentAuthChange(ConcurrentSettingsSaveTestCase):
    def test_a_stale_full_page_save_does_not_overwrite_a_rotated_certificate(self):
        real_decision = settings_handler.changed_auth_settings

        def decide_then_park(org, new_values):
            restricted = real_decision(org, new_values)
            self.park_the_plain_admin()

            return restricted

        with patch.object(settings_handler, "changed_auth_settings", decide_then_park):
            self.run_staged(self.stale_request(), self.rotation_request())

        self.assertEqual(CERT_B, self.stored_cert(), "a stale save reverted a certificate a super admin had rotated")
        self.assertEqual(200, self.outcomes["rotation"], "the super admin's rotation was refused")
        self.assertEqual(["stale", "rotation"], self.finished, "the rotation did not wait for the save in front of it")


class TestTheDecisionReadsTheRowItLocked(ConcurrentSettingsSaveTestCase):
    def test_a_save_that_locks_late_is_measured_against_the_rotated_value(self):
        real_dispatch = BaseResource.dispatch_request

        def park_then_dispatch(resource, *args, **kwargs):
            self.park_the_plain_admin()

            return real_dispatch(resource, *args, **kwargs)

        with patch.object(settings_handler.OrganizationSettings, "dispatch_request", park_then_dispatch):
            self.run_staged(self.stale_request(), self.rotation_request())

        self.assertEqual(CERT_B, self.stored_cert(), "a stale save reverted a certificate a super admin had rotated")
        self.assertEqual(403, self.outcomes["stale"], "a plain admin was allowed to write back a superseded value")
        self.assertEqual(200, self.outcomes["rotation"], "the super admin's rotation was refused")
        self.assertEqual(["rotation", "stale"], self.finished, "the save did not land behind the rotation")
