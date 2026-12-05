from unittest import TestCase, mock

from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool, QueuePool

from redash.models import db
from redash.models.base import engine_options
from redash.utils import json_dumps, json_loads
from tests import BaseTestCase

UNCONNECTED_URL = "postgresql://user@db.invalid/db"
DEFAULT_POOL_SETTINGS = {
    "SQLALCHEMY_ENABLE_POOL_PRE_PING": False,
    "SQLALCHEMY_DISABLE_POOL": False,
    "SQLALCHEMY_POOL_SIZE": None,
    "SQLALCHEMY_MAX_OVERFLOW": None,
}


def engine_built_with(**overrides):
    with mock.patch.multiple("redash.settings", **{**DEFAULT_POOL_SETTINGS, **overrides}):
        return create_engine(UNCONNECTED_URL, **engine_options())


class TestEngineOptionsFollowPoolSettings(TestCase):
    def test_defaults_give_an_unpinged_queue_pool_of_sqlalchemy_default_size(self):
        pool = engine_built_with().pool

        self.assertIsInstance(pool, QueuePool)
        self.assertFalse(pool._pre_ping)
        self.assertEqual(5, pool.size())
        self.assertEqual(10, pool._max_overflow)

    def test_pre_ping_setting_turns_on_pool_pre_ping(self):
        self.assertTrue(engine_built_with(SQLALCHEMY_ENABLE_POOL_PRE_PING=True).pool._pre_ping)

    def test_pool_size_and_max_overflow_settings_size_the_queue_pool(self):
        pool = engine_built_with(SQLALCHEMY_POOL_SIZE=3, SQLALCHEMY_MAX_OVERFLOW=7).pool

        self.assertEqual(3, pool.size())
        self.assertEqual(7, pool._max_overflow)

    def test_disable_pool_uses_a_null_pool_even_when_a_pool_size_is_set(self):
        engine = engine_built_with(SQLALCHEMY_DISABLE_POOL=True, SQLALCHEMY_POOL_SIZE=3, SQLALCHEMY_MAX_OVERFLOW=7)

        self.assertIsInstance(engine.pool, NullPool)

    def test_disable_pool_keeps_pre_ping(self):
        engine = engine_built_with(SQLALCHEMY_DISABLE_POOL=True, SQLALCHEMY_ENABLE_POOL_PRE_PING=True)

        self.assertTrue(engine.pool._pre_ping)


class TestApplicationEngine(BaseTestCase):
    def test_json_columns_use_the_redash_serializer_and_deserializer(self):
        self.assertIs(json_dumps, db.engine.dialect._json_serializer)
        self.assertIs(json_loads, db.engine.dialect._json_deserializer)

    def test_application_engine_uses_a_queue_pool_under_default_settings(self):
        self.assertIsInstance(db.engine.pool, QueuePool)
