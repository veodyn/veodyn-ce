import importlib
import os
from unittest.mock import patch

from flask import render_template

from redash import settings
from tests import BaseTestCase

NONEXISTENT_STATIC_ASSETS_PATH = "/nonexistent/redash-client-dist-for-tests"


class TestHeadlessBoot(BaseTestCase):
    def setUp(self):
        with patch("redash.settings.STATIC_ASSETS_PATH", NONEXISTENT_STATIC_ASSETS_PATH):
            super().setUp()

    def test_root_returns_404_json_when_ui_base_url_is_unset(self):
        with patch("redash.settings.UI_BASE_URL", ""):
            res = self.make_request("get", "/", user=False, is_json=False)

        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.mimetype, "application/json")
        body = res.get_json()
        self.assertIn("no_ui", body["error"])
        self.assertIn("UI_BASE_URL", body["message"])

    def test_root_redirects_to_ui_base_url_when_set(self):
        with patch("redash.settings.UI_BASE_URL", "https://app.example.com"):
            res = self.make_request("get", "/", user=False, is_json=False)

        self.assertEqual(res.status_code, 302)
        self.assertEqual(res.location, "https://app.example.com")

    def test_default_ui_base_url_does_not_redirect_to_host(self):
        original_ui_base_url = os.environ.pop("REDASH_UI_BASE_URL", None)
        os.environ["REDASH_HOST"] = "http://localhost:5001"
        try:
            importlib.reload(settings)
            self.assertEqual(settings.UI_BASE_URL, "")

            with patch("redash.settings.STATIC_ASSETS_PATH", NONEXISTENT_STATIC_ASSETS_PATH):
                res = self.make_request("get", "/", user=False, is_json=False)

            self.assertEqual(res.status_code, 404)
            self.assertNotEqual(res.status_code, 302)
        finally:
            if original_ui_base_url is not None:
                os.environ["REDASH_UI_BASE_URL"] = original_ui_base_url
            importlib.reload(settings)

    def test_known_api_endpoint_still_works(self):
        res = self.make_request("get", "/api/dashboards")

        self.assertEqual(res.status_code, 200)
        self.assertIn("results", res.json)

    def test_login_page_renders_with_no_client_build(self):
        res = self.make_request("get", "/login", user=False, is_json=False)

        self.assertEqual(res.status_code, 200)
        html = res.get_data(as_text=True)
        self.assertNotIn("/static/images/", html)
        self.assertNotIn("asset_url", html)

    def test_multi_org_html_still_renders(self):
        with patch("redash.settings.MULTI_ORG", True):
            html = render_template("multi_org.html", base_href="https://app.example.com/")

        self.assertIn("application-root", html)
