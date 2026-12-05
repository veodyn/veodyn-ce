import os

from redash import settings


def test_settings_were_read_after_the_suite_set_its_environment():
    assert settings.ENFORCE_CSRF is False
    assert settings.MULTI_ORG is True
    assert settings.RQ_REDIS_URL == os.environ["RQ_REDIS_URL"]
