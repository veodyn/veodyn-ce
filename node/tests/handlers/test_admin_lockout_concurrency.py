import threading
import time
from unittest.mock import patch

from redash import permissions
from redash.models import Group, User, db
from tests import BaseTestCase


class TestConcurrentDisableCannotEmptyTheAdmins(BaseTestCase):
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

    def disable_request(self, org_slug, actor_id, target_id, outcomes):
        def body():
            actor = User.query.get(actor_id)
            client = self.app.test_client()
            with client.session_transaction() as session:
                session["_user_id"] = actor.get_id()

            response = client.post(
                "/{}/api/users/{}/disable".format(org_slug, target_id),
                content_type="application/json",
            )
            outcomes.append(response.status_code)

        return body

    def test_two_admins_disabling_each_other_leave_one_enabled(self):
        group = self.factory.create_group(permissions=Group.DEFAULT_PERMISSIONS + ["admin"])
        db.session.commit()
        first = self.factory.create_user(group_ids=[group.id])
        second = self.factory.create_user(group_ids=[group.id])
        db.session.commit()
        org_slug, first_id, second_id = self.factory.org.slug, first.id, second.id
        outcomes = []

        real_count = permissions.enabled_admin_count

        def slow_count(org):
            count = real_count(org)
            time.sleep(1)
            return count

        with patch("redash.permissions.enabled_admin_count", slow_count):
            self.run_concurrently(
                self.disable_request(org_slug, first_id, second_id, outcomes),
                self.disable_request(org_slug, second_id, first_id, outcomes),
            )

        self.assertEqual([200, 400], sorted(outcomes), "both disables were accepted")

        db.session.remove()
        still_enabled = User.query.filter(User.id.in_([first_id, second_id]), User.disabled_at.is_(None)).count()
        self.assertEqual(1, still_enabled, "the organization was left with no enabled admin")
