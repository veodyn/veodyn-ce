import threading

from sqlalchemy import event
from sqlalchemy.orm import Session

from redash.models import Group, User, db
from redash.utils import json_dumps
from tests import BaseTestCase

UPDATER = "updater"

PARK_SECONDS = 5


class TestUserUpdateTakesTheOrgLockFirst(BaseTestCase):
    def setUp(self):
        super().setUp()
        group = self.factory.create_group(permissions=Group.DEFAULT_PERMISSIONS + ["admin"])
        ordinary = self.factory.create_group(permissions=["view_query"])
        db.session.commit()
        target = self.factory.create_user(group_ids=[group.id])
        actor = self.factory.create_user(group_ids=[group.id])
        db.session.commit()

        self.org_slug = self.factory.org.slug
        self.target_id, self.actor_id = target.id, actor.id
        self.group_id, self.ordinary_id = group.id, ordinary.id

        self.updater_flushed = threading.Event()
        event.listen(Session, "after_flush", self.park_on_first_flush)

    def tearDown(self):
        event.remove(Session, "after_flush", self.park_on_first_flush)
        super().tearDown()

    def park_on_first_flush(self, session, flush_context):
        if threading.current_thread().name != UPDATER or self.updater_flushed.is_set():
            return

        self.updater_flushed.set()
        threading.Event().wait(PARK_SECONDS)

    def client_for(self, user_id):
        client = self.app.test_client()
        with client.session_transaction() as session:
            session["_user_id"] = User.query.get(user_id).get_id()

        return client

    def update_request(self, outcomes):
        def body():
            response = self.client_for(self.target_id).post(
                "/{}/api/users/{}".format(self.org_slug, self.target_id),
                data=json_dumps(
                    {
                        "password": "changed1234",
                        "old_password": "test1234",
                        "group_ids": [self.group_id, self.ordinary_id],
                    }
                ),
                content_type="application/json",
            )
            outcomes["update"] = response.status_code

        return body

    def disable_request(self, outcomes):
        def body():
            response = self.client_for(self.actor_id).post(
                "/{}/api/users/{}/disable".format(self.org_slug, self.target_id),
                content_type="application/json",
            )
            outcomes["disable"] = response.status_code

        return body

    def run_staged(self, updater_body, disabler_body):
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

        updater = threading.Thread(target=isolated(updater_body), name=UPDATER)
        disabler = threading.Thread(target=isolated(disabler_body), name="disabler")

        updater.start()
        self.assertTrue(self.updater_flushed.wait(timeout=60), "the update request never flushed")
        disabler.start()

        for thread in (updater, disabler):
            thread.join(timeout=120)
            self.assertFalse(thread.is_alive(), "a concurrent transaction never finished")

        return errors

    def test_an_update_and_a_disable_of_the_same_account_do_not_deadlock(self):
        outcomes = {}

        errors = self.run_staged(self.update_request(outcomes), self.disable_request(outcomes))

        if errors:
            raise errors[0]

        self.assertEqual({"update": 200, "disable": 200}, outcomes)

        db.session.remove()
        self.assertTrue(User.query.get(self.target_id).is_disabled)
        self.assertIn(self.ordinary_id, User.query.get(self.target_id).group_ids)
