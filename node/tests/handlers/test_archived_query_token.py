import time

from flask import request

from redash import models
from redash.authentication import hmac_load_user_from_request, sign
from redash.models import db
from redash.permissions import has_access_to_object, view_only
from tests import BaseTestCase


class ArchivedQueryTokenTestCase(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.data_source = self.factory.create_data_source(group=self.factory.org.default_group, view_only=False)
        self.query = self.factory.create_query(data_source=self.data_source)
        self.query.latest_query_data = self.factory.create_query_result(
            data_source=self.data_source,
            query_text=self.query.query_text,
            query_hash=self.query.query_hash,
        )
        db.session.commit()

    def archive_the_query(self):
        self.query.archive()
        db.session.commit()

    def execute(self):
        return self.make_request(
            "post",
            "/api/queries/{}/results?api_key={}".format(self.query.id, self.query.api_key),
            user=False,
            data={"parameters": {}},
        )

    def read_cached_results(self):
        return self.make_request(
            "get",
            "/api/queries/{}/results.json?api_key={}".format(self.query.id, self.query.api_key),
            user=False,
        )

    def read_the_query(self):
        return self.make_request(
            "get",
            "/api/queries/{}?api_key={}".format(self.query.id, self.query.api_key),
            user=False,
        )


class TestArchivedQueryTokenIsRefused(ArchivedQueryTokenTestCase):
    def test_refuses_execution(self):
        self.archive_the_query()

        self.assertEqual(404, self.execute().status_code)

    def test_refuses_cached_results(self):
        self.archive_the_query()

        self.assertEqual(404, self.read_cached_results().status_code)

    def test_refuses_the_query_definition(self):
        self.archive_the_query()

        self.assertEqual(404, self.read_the_query().status_code)

    def test_has_access_to_object_refuses_the_archived_query_directly(self):
        key = self.query.api_key
        self.assertTrue(has_access_to_object(self.query, key, view_only))

        self.archive_the_query()

        self.assertFalse(has_access_to_object(self.query, key, view_only))


class TestArchivedQueryTokenStillWorksWhileLive(ArchivedQueryTokenTestCase):
    def test_executes(self):
        response = self.execute()

        self.assertEqual(200, response.status_code)
        self.assertIn("query_result", response.json)

    def test_reads_cached_results(self):
        self.assertEqual(200, self.read_cached_results().status_code)

    def test_reads_the_query_definition(self):
        response = self.read_the_query()

        self.assertEqual(200, response.status_code)
        self.assertEqual(self.query.id, response.json["id"])


class TestArchivedQueryHmacSignatureIsRefused(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.query = self.factory.create_query(api_key="10")
        models.db.session.flush()
        self.path = "/{}/api/queries/{}".format(self.query.org.slug, self.query.id)
        self.expires = time.time() + 1800

    def load_user(self):
        with self.app.test_client() as c:
            c.get(
                self.path,
                query_string={
                    "signature": sign(self.query.api_key, self.path, self.expires),
                    "expires": self.expires,
                },
            )
            return hmac_load_user_from_request(request)

    def test_a_correct_signature_still_works_while_the_query_is_live(self):
        self.assertIsNotNone(self.load_user())

    def test_a_correct_signature_is_refused_once_the_query_is_archived(self):
        self.query.archive()
        models.db.session.commit()

        self.assertIsNone(self.load_user())
