import threading
from unittest.mock import patch

from redash import permissions
from redash.models import Group, User, db
from tests import BaseTestCase

SUPER_ADMIN_ENDPOINT = "/api/admin/queries/rq_status"

MEMBER_ADD_THREAD = "member-add"

GRANT_WAIT_SECONDS = 3


class GroupPromotionRaceTestCase(BaseTestCase):
    def run_concurrently(self, *named_bodies):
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

        threads = [threading.Thread(target=isolated(body), name=name) for name, body in named_bodies]

        for thread in threads:
            thread.start()

        for thread in threads:
            thread.join(timeout=60)
            self.assertFalse(thread.is_alive(), "a concurrent transaction never finished")

        if errors:
            raise errors[0]

    def client_for(self, actor_id):
        actor = User.query.get(actor_id)
        client = self.app.test_client()
        with client.session_transaction() as session:
            session["_user_id"] = actor.get_id()

        return client

    def add_member_request(self, actor_id, group_id, target_id, outcomes):
        def body():
            response = self.client_for(actor_id).post(
                "/{}/api/groups/{}/members".format(self.org_slug, group_id),
                json={"user_id": target_id},
            )
            outcomes.append(("add_member", response.status_code))

        return body

    def grant_super_admin(self, actor_id, group_id, outcomes):
        def body():
            response = self.client_for(actor_id).post(
                "/{}/api/groups/{}".format(self.org_slug, group_id),
                json={"name": "Team", "permissions": ["view_query", "super_admin"]},
            )
            outcomes.append(("grant", response.status_code))

        return body

    def promotable_team_setup(self):
        admin_group = self.factory.create_group(permissions=Group.DEFAULT_PERMISSIONS + ["admin"])
        team = self.factory.create_group(name="Team", permissions=["view_query"])
        db.session.commit()
        plain_admin = self.factory.create_user(group_ids=[admin_group.id])
        super_admin = self.factory.create_admin()
        db.session.commit()
        target = self.factory.create_user()
        db.session.commit()

        self.org_slug = self.factory.org.slug
        captured = self.harvest_key(plain_admin, target)
        self.assertNotEqual(200, self.reaches_super_admin_endpoint(captured))

        return plain_admin.id, super_admin.id, team.id, target.id, captured

    def harvest_key(self, reader, target):
        response = self.make_request("get", "/api/users/{}".format(target.id), user=reader)
        self.assertEqual(200, response.status_code)
        key = response.json.get("api_key")
        self.assertTrue(key, "the admin could not read the key this test is about")
        return key

    def key_of(self, user_id):
        db.session.expire_all()
        return User.query.get(user_id).api_key

    def reaches_super_admin_endpoint(self, api_key):
        response = self.app.test_client().get("{}?api_key={}".format(SUPER_ADMIN_ENDPOINT, api_key))
        return response.status_code

    def assert_the_crossing_landed_and_the_key_did_not(self, outcomes, team_id, target_id, captured):
        db.session.remove()
        self.assertEqual([("add_member", 200), ("grant", 200)], sorted(outcomes), "a request was refused")

        promoted = User.query.get(target_id)
        self.assertIn(team_id, promoted.group_ids, "the membership was lost")
        self.assertIn("super_admin", promoted.permissions, "the grant was lost")

        self.assertNotEqual(
            200, self.reaches_super_admin_endpoint(captured), "the captured key was still a super admin"
        )
        self.assertNotEqual(captured, self.key_of(target_id), "the key was never rotated")
        self.assertEqual(200, self.reaches_super_admin_endpoint(self.key_of(target_id)))


class TestTheMemberAddIsSerializedAgainstTheGrant(GroupPromotionRaceTestCase):
    def test_a_captured_key_does_not_survive_a_concurrent_join_and_grant(self):
        plain_admin_id, super_admin_id, team_id, target_id, captured = self.promotable_team_setup()
        outcomes = []

        decided = threading.Event()
        granted = threading.Event()
        real_rotate = permissions.rotate_promoted_api_keys

        def rotate_then_hold(users, held_before):
            real_rotate(users, held_before)
            if threading.current_thread().name != MEMBER_ADD_THREAD:
                return

            db.session.flush()
            decided.set()
            granted.wait(timeout=GRANT_WAIT_SECONDS)

        def grant_once_the_member_add_has_decided():
            self.assertTrue(decided.wait(timeout=30), "the member add never got as far as deciding")
            try:
                self.grant_super_admin(super_admin_id, team_id, outcomes)()
            finally:
                granted.set()

        with patch("redash.handlers.groups.rotate_promoted_api_keys", rotate_then_hold):
            self.run_concurrently(
                (MEMBER_ADD_THREAD, self.add_member_request(plain_admin_id, team_id, target_id, outcomes)),
                ("grant", grant_once_the_member_add_has_decided),
            )

        self.assert_the_crossing_landed_and_the_key_did_not(outcomes, team_id, target_id, captured)


class TestAnAdminCannotOutrunTheirOwnDemotion(GroupPromotionRaceTestCase):
    def demoted_admin_setup(self):
        team = self.factory.create_group(name="Team", permissions=["view_query"])
        db.session.commit()
        actor = self.factory.create_user(group_ids=[self.factory.default_group.id, self.factory.admin_group.id])
        remover = self.factory.create_admin()
        db.session.commit()

        self.org_slug = self.factory.org.slug
        self.assertIn("super_admin", actor.permissions, "the actor was never a super admin to begin with")

        return actor.id, remover.id, team.id, self.factory.admin_group.id

    def remove_member_request(self, actor_id, group_id, target_id, outcomes):
        def body():
            response = self.client_for(actor_id).delete(
                "/{}/api/groups/{}/members/{}".format(self.org_slug, group_id, target_id),
                content_type="application/json",
            )
            outcomes.append(("remove_member", response.status_code))

        return body

    def test_a_self_add_cannot_resurrect_a_group_just_removed(self):
        actor_id, remover_id, team_id, admin_group_id = self.demoted_admin_setup()
        outcomes = []

        at_the_lock = threading.Event()
        removed = threading.Event()
        real_lock = permissions.lock_org_admin_state

        def lock_once_the_demotion_has_landed(org):
            if threading.current_thread().name == MEMBER_ADD_THREAD:
                at_the_lock.set()
                self.assertTrue(removed.wait(timeout=30), "the demotion never finished")
            return real_lock(org)

        def demote_once_the_member_add_is_at_the_lock():
            self.assertTrue(at_the_lock.wait(timeout=30), "the member add never reached its lock")
            try:
                self.remove_member_request(remover_id, admin_group_id, actor_id, outcomes)()
            finally:
                removed.set()

        with patch("redash.handlers.groups.lock_org_admin_state", lock_once_the_demotion_has_landed):
            self.run_concurrently(
                (MEMBER_ADD_THREAD, self.add_member_request(actor_id, team_id, actor_id, outcomes)),
                ("demote", demote_once_the_member_add_is_at_the_lock),
            )

        db.session.remove()
        self.assertEqual([("add_member", 200), ("remove_member", 200)], sorted(outcomes), "a request was refused")

        demoted = User.query.get(actor_id)
        self.assertIn(team_id, demoted.group_ids, "the membership this request was actually for was lost")
        self.assertNotIn(admin_group_id, demoted.group_ids, "the removed group came back")
        self.assertNotIn("super_admin", demoted.permissions, "the admin outran their own demotion")
