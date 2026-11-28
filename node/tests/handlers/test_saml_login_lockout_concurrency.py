import threading
import time
from unittest.mock import patch

from redash import permissions
from redash.models import Group, User, db
from tests import BaseTestCase


class TestSamlLoginRacingAMembershipChange(BaseTestCase):
    def run_concurrently(self, *bodies):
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

        threads = [threading.Thread(target=isolated(body)) for body in bodies]

        for thread in threads:
            thread.start()

        for thread in threads:
            thread.join(timeout=60)
            self.assertFalse(thread.is_alive(), "a concurrent transaction never finished")

        if errors:
            raise errors[0]

    def saml_login(self, user_id, group_names):
        def body():
            User.query.get(user_id).update_group_assignments(group_names)

        return body

    def remove_member_request(self, org_slug, actor_id, group_id, target_id, outcomes):
        def body():
            actor = User.query.get(actor_id)
            client = self.app.test_client()
            with client.session_transaction() as session:
                session["_user_id"] = actor.get_id()

            response = client.delete(
                "/{}/api/groups/{}/members/{}".format(org_slug, group_id, target_id),
                content_type="application/json",
            )
            outcomes.append(response.status_code)

        return body

    def two_admins_in_one_regular_group(self):
        group = self.factory.create_group(name="Engineering", permissions=Group.DEFAULT_PERMISSIONS + ["admin"])
        db.session.commit()
        first = self.factory.create_user(group_ids=[self.factory.default_group.id, group.id])
        second = self.factory.create_user(group_ids=[self.factory.default_group.id, group.id])
        db.session.commit()

        return group.id, first.id, second.id

    def test_a_login_racing_a_removal_cannot_drop_the_last_admin(self):
        group_id, first_id, second_id = self.two_admins_in_one_regular_group()
        org_slug = self.factory.org.slug
        outcomes = []
        counted = threading.Event()
        real_count = permissions.enabled_admin_count

        def slow_count(org):
            count = real_count(org)
            counted.set()
            time.sleep(1.5)
            return count

        def login_once_the_removal_has_counted():
            self.assertTrue(counted.wait(timeout=30), "the other transaction never got as far as counting")
            User.query.get(first_id).update_group_assignments([])

        with patch("redash.permissions.enabled_admin_count", slow_count):
            self.run_concurrently(
                self.remove_member_request(org_slug, first_id, group_id, second_id, outcomes),
                login_once_the_removal_has_counted,
            )

        db.session.remove()
        self.assertEqual(
            1, permissions.enabled_admin_count(self.factory.org), "the organization was left unadministered"
        )

        self.assertEqual([200], outcomes)
        self.assertIn(group_id, User.query.get(first_id).group_ids)

    def test_two_logins_giving_up_the_same_group_leave_one_admin(self):
        group_id, first_id, second_id = self.two_admins_in_one_regular_group()
        real_count = permissions.enabled_admin_count

        def slow_count(org):
            count = real_count(org)
            time.sleep(1)
            return count

        with patch("redash.permissions.enabled_admin_count", slow_count):
            self.run_concurrently(
                self.saml_login(first_id, []),
                self.saml_login(second_id, []),
            )

        db.session.remove()
        self.assertEqual(1, permissions.enabled_admin_count(self.factory.org))
        kept = [uid for uid in (first_id, second_id) if group_id in User.query.get(uid).group_ids]
        self.assertEqual(1, len(kept), "the group was kept by both or by neither")
