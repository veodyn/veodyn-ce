from unittest.mock import patch

from redash.utils import base_url


class TestUiBaseUrl:
    def test_prefers_the_ui_base_url_when_set(self):
        with patch("redash.settings.UI_BASE_URL", "https://app.example.com"), \
             patch("redash.settings.HOST", "https://api.example.com"), \
             patch("redash.settings.MULTI_ORG", False):
            assert base_url(None) == "https://app.example.com"

    def test_falls_back_to_host_when_unset(self):
        with patch("redash.settings.UI_BASE_URL", ""), \
             patch("redash.settings.HOST", "https://api.example.com"), \
             patch("redash.settings.MULTI_ORG", False):
            assert base_url(None) == "https://api.example.com"
