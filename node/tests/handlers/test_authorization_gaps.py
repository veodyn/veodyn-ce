import time

from flask import request

from redash import models
from redash.authentication import (
    get_user_from_api_key,
    hmac_load_user_from_request,
    sign,
)
from redash.models import AccessPermission
from redash.permissions import ACCESS_TYPE_MODIFY, has_access_to_object, view_only
from tests import BaseTestCase


class TestObjectPermissionsListGetRequiresOwner(BaseTestCase):
    def test_owner_still_reads_the_acl(self):
        query = self.factory.create_query()

        rv = self.make_request("get", "/api/queries/{}/acl".format(query.id), user=self.factory.user)

        self.assertEqual(200, rv.status_code)

    def test_admin_still_reads_the_acl(self):
        query = self.factory.create_query()
        admin = self.factory.create_admin()

        rv = self.make_request("get", "/api/queries/{}/acl".format(query.id), user=admin)

        self.assertEqual(200, rv.status_code)

    def test_another_member_of_the_org_is_refused(self):
        query = self.factory.create_query()
        other_user = self.factory.create_user()

        rv = self.make_request("get", "/api/queries/{}/acl".format(query.id), user=other_user)

        self.assertEqual(403, rv.status_code)

    def test_a_grantee_with_modify_access_is_refused_too(self):
        query = self.factory.create_query()
        grantee = self.factory.create_user()
        AccessPermission.grant(
            obj=query,
            access_type=ACCESS_TYPE_MODIFY,
            grantor=self.factory.user,
            grantee=grantee,
        )

        rv = self.make_request("get", "/api/queries/{}/acl".format(query.id), user=grantee)

        self.assertEqual(403, rv.status_code)


class TestRevokeGranteeIsOrgScoped(BaseTestCase):
    def test_a_user_id_from_another_org_is_refused(self):
        query = self.factory.create_query()
        outsider = self.factory.create_user(org=self.factory.create_org())
        models.db.session.flush()

        rv = self.make_request(
            "delete",
            "/api/queries/{}/acl".format(query.id),
            data={"access_type": ACCESS_TYPE_MODIFY, "user_id": outsider.id},
        )

        self.assertEqual(400, rv.status_code)

    def test_the_refusal_leaves_a_legitimate_grant_alone(self):
        query = self.factory.create_query()
        grantee = self.factory.create_user()
        outsider = self.factory.create_user(org=self.factory.create_org())
        AccessPermission.grant(
            obj=query,
            access_type=ACCESS_TYPE_MODIFY,
            grantor=self.factory.user,
            grantee=grantee,
        )
        models.db.session.flush()

        refused = self.make_request(
            "delete",
            "/api/queries/{}/acl".format(query.id),
            data={"access_type": ACCESS_TYPE_MODIFY, "user_id": outsider.id},
        )
        self.assertEqual(400, refused.status_code)

        rv = self.make_request("get", "/api/queries/{}/acl".format(query.id), user=self.factory.user)
        self.assertEqual(200, rv.status_code)
        self.assertEqual([grantee.id], [g["id"] for g in rv.json[ACCESS_TYPE_MODIFY]])


class TestJobOwnership(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.group = self.factory.create_group()
        self.source = self.factory.create_data_source(group=self.group)
        self.owner = self.factory.create_user(group_ids=[self.group.id])

    def enqueue(self, user=None):
        user = user or self.owner
        query = self.factory.create_query(user=user, data_source=self.source)
        rv = self.make_request(
            "post",
            "/api/queries/{}/results".format(query.id),
            data={"parameters": {}},
            user=user,
        )
        self.assertEqual(200, rv.status_code)
        return rv.json["job"]["id"]

    def test_owner_reads_and_cancels_their_own_job(self):
        job_id = self.enqueue()

        self.assertEqual(
            200, self.make_request("get", "/api/jobs/{}".format(job_id), user=self.owner).status_code
        )
        self.assertEqual(
            200, self.make_request("delete", "/api/jobs/{}".format(job_id), user=self.owner).status_code
        )

    def test_a_user_without_access_to_the_query_gets_404(self):
        job_id = self.enqueue()
        outsider = self.factory.create_user()

        self.assertEqual(
            404,
            self.make_request("get", "/api/jobs/{}".format(job_id), user=outsider).status_code,
        )
        self.assertEqual(
            404,
            self.make_request("delete", "/api/jobs/{}".format(job_id), user=outsider).status_code,
        )

    def test_an_unknown_job_id_is_404_rather_than_an_error(self):
        rv = self.make_request("get", "/api/jobs/no-such-job")

        self.assertEqual(404, rv.status_code)

    def test_a_schema_job_is_pollable_by_anyone_who_may_see_the_data_source(self):
        rv = self.make_request(
            "get",
            "/api/data_sources/{}/schema?refresh=true".format(self.factory.data_source.id),
            user=self.factory.user,
        )
        self.assertEqual(200, rv.status_code)
        job_id = rv.json["job"]["id"]

        polled = self.make_request("get", "/api/jobs/{}".format(job_id), user=self.factory.user)

        self.assertEqual(200, polled.status_code)

    def test_a_schema_job_is_refused_without_access_to_its_data_source(self):
        source = self.factory.create_data_source(group=self.factory.create_group())
        rv = self.make_request(
            "get",
            "/api/data_sources/{}/schema?refresh=true".format(source.id),
            user=self.factory.create_admin(),
        )
        self.assertEqual(200, rv.status_code)
        job_id = rv.json["job"]["id"]

        outsider = self.factory.create_user()
        polled = self.make_request("get", "/api/jobs/{}".format(job_id), user=outsider)

        self.assertEqual(404, polled.status_code)

    def test_a_second_reader_of_the_same_query_may_poll_its_shared_job(self):
        query = self.factory.create_query(user=self.factory.user)
        first = self.make_request(
            "post",
            "/api/queries/{}/results".format(query.id),
            data={"parameters": {}},
            user=self.factory.user,
        )
        self.assertEqual(200, first.status_code)
        job_id = first.json["job"]["id"]

        reader = self.factory.create_user()
        polled = self.make_request("get", "/api/jobs/{}".format(job_id), user=reader)

        self.assertEqual(200, polled.status_code)

    def test_an_admin_may_read_and_cancel(self):
        job_id = self.enqueue()
        admin = self.factory.create_admin()

        self.assertEqual(
            200,
            self.make_request("get", "/api/jobs/{}".format(job_id), user=admin).status_code,
        )
        self.assertEqual(
            200,
            self.make_request("delete", "/api/jobs/{}".format(job_id), user=admin).status_code,
        )


class TestSecretComparisonVerdictUnchanged(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.query = self.factory.create_query(api_key="q" * 40)
        models.db.session.flush()
        self.path = "/{}/api/queries/{}".format(self.query.org.slug, self.query.id)
        self.expires = time.time() + 1800

    def load_with_signature(self, signature, **extra):
        with self.app.test_client() as c:
            c.get(self.path, query_string=dict({"signature": signature, "expires": self.expires}, **extra))
            return hmac_load_user_from_request(request)

    def test_query_signature_verdicts(self):
        correct = sign(self.query.api_key, self.path, self.expires)

        self.assertIsNotNone(self.load_with_signature(correct))
        self.assertIsNone(self.load_with_signature("0" * len(correct)))

    def test_user_signature_verdicts(self):
        user = self.factory.create_user(api_key="u" * 40)
        models.db.session.flush()
        correct = sign(user.api_key, self.path, self.expires)

        self.assertIsNotNone(self.load_with_signature(correct, user_id=user.id))
        self.assertIsNone(self.load_with_signature("0" * len(correct), user_id=user.id))

    def test_query_api_key_lookup_verdicts(self):
        with self.app.test_client() as c:
            c.get(self.path)
            self.assertIsNotNone(get_user_from_api_key(self.query.api_key, self.query.id))
            self.assertIsNone(get_user_from_api_key("z" * 40, self.query.id))

    def test_a_non_ascii_credential_is_refused_rather_than_erroring(self):
        hostile = "á" * 40

        rv = self.get_request("/api/queries/{}?api_key={}".format(self.query.id, hostile), org=self.factory.org)

        self.assertEqual(404, rv.status_code)

    def test_a_non_ascii_signature_is_refused_rather_than_erroring(self):
        self.assertIsNone(self.load_with_signature("á" * 40))

    def test_has_access_to_object_verdicts(self):
        self.assertEqual(view_only, has_access_to_object(self.query, self.query.api_key, view_only))
        self.assertFalse(has_access_to_object(self.query, "z" * 40, view_only))
        self.assertFalse(has_access_to_object(self.query, None, view_only))
