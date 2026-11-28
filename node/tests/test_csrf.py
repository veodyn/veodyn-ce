import os
import subprocess
import sys
from unittest import TestCase

from redash import settings
from redash.app import create_app
from redash.utils import json_dumps
from tests import BaseTestCase, authenticate_request, get_test_app


class TestEnforceCsrfDefault(TestCase):
    def test_the_shipped_default_is_on(self):
        env = {k: v for k, v in os.environ.items() if k != "REDASH_ENFORCE_CSRF"}
        env["REDASH_COOKIE_SECRET"] = "test-secret-for-import"

        result = subprocess.run(
            [sys.executable, "-c", "from redash import settings; print(settings.ENFORCE_CSRF)"],
            capture_output=True,
            text=True,
            env=env,
            check=True,
        )

        self.assertEqual("True", result.stdout.strip())

_csrf_app = None


def get_csrf_app():
    global _csrf_app
    if _csrf_app is None:
        get_test_app()
        original = settings.ENFORCE_CSRF
        settings.ENFORCE_CSRF = True
        try:
            app = create_app()
        finally:
            settings.ENFORCE_CSRF = original
        app.config["TESTING"] = True
        _csrf_app = app
    return _csrf_app


class CsrfTestCase(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.app_ctx.pop()
        self.app = get_csrf_app()
        self.app_ctx = self.app.app_context()
        self.app_ctx.push()
        self.client = self.app.test_client()

    def queries_path(self):
        return "/{}/api/queries".format(self.factory.org.slug)

    def post_query(self, client, path=None, headers=None):
        payload = {
            "name": "CSRF probe",
            "query": "SELECT 1",
            "data_source_id": self.factory.data_source.id,
        }
        return client.post(
            path or self.queries_path(),
            data=json_dumps(payload),
            content_type="application/json",
            headers=headers or {},
        )

    def test_api_key_authenticated_post_needs_no_csrf_token(self):
        client = self.app.test_client()
        path = "{}?api_key={}".format(self.queries_path(), self.factory.user.api_key)

        response = self.post_query(client, path=path)

        self.assertEqual(200, response.status_code)
        with client.session_transaction() as sess:
            self.assertNotIn("_user_id", sess)

    def test_session_authenticated_post_without_csrf_token_is_rejected(self):
        client = self.app.test_client()
        authenticate_request(client, self.factory.user)

        response = self.post_query(client)

        self.assertEqual(400, response.status_code)

    def test_session_authenticated_post_with_csrf_token_succeeds(self):
        client = self.app.test_client()
        authenticate_request(client, self.factory.user)
        client.get("/{}/api/session".format(self.factory.org.slug))
        token = client.get_cookie("csrf_token").value

        response = self.post_query(client, headers={"X-CSRF-TOKEN": token})

        self.assertEqual(200, response.status_code)
