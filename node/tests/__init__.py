import datetime
import logging
import os
from contextlib import contextmanager
from unittest import TestCase

from flask import g, request_started

_worker = os.environ.get("PYTEST_XDIST_WORKER")
_slot = int(_worker[2:]) if _worker else None

if _slot is None:
    _redash_db, _rq_db = 5, 6
else:
    _redash_db, _rq_db = 2 + 2 * _slot, 3 + 2 * _slot
    if _rq_db > 15:
        raise RuntimeError("pytest-xdist worker {} has no redis database left; use -n 7 or fewer".format(_worker))

os.environ["REDASH_REDIS_URL"] = os.environ.get("REDASH_REDIS_URL", "redis://localhost:6379/0").replace(
    "/0", "/{}".format(_redash_db)
)
os.environ["RQ_REDIS_URL"] = os.environ["REDASH_REDIS_URL"].replace(
    "/{}".format(_redash_db), "/{}".format(_rq_db)
)

if _worker:
    os.environ["REDASH_DATABASE_URL"] = (
        os.environ.get("REDASH_DATABASE_URL", "postgresql://postgres@postgres/tests") + "_" + _worker
    )

os.environ["REDASH_GOOGLE_CLIENT_ID"] = "dummy"
os.environ["REDASH_GOOGLE_CLIENT_SECRET"] = "dummy"
os.environ["REDASH_MULTI_ORG"] = "true"

os.environ["REDASH_RATELIMIT_ENABLED"] = "true"

os.environ["REDASH_ENFORCE_CSRF"] = "false"

from redash import limiter, redis_connection  # noqa: E402
from redash.app import create_app  # noqa: E402
from redash.models import db  # noqa: E402
from redash.utils import json_dumps  # noqa: E402
from tests.factories import Factory, user_factory  # noqa: E402

logging.disable(logging.INFO)
logging.getLogger("metrics").setLevel(logging.ERROR)


def authenticate_request(c, user):
    with c.session_transaction() as sess:
        sess["_user_id"] = user.get_id()


@contextmanager
def authenticated_user(c, user=None):
    if not user:
        user = user_factory.create()
        db.session.commit()
    authenticate_request(c, user)

    yield user


_app = None


def forget_login_user_at_request_start(sender, **extra):
    g.pop("_login_user", None)


def create_worker_database():
    from sqlalchemy import create_engine, text

    url = os.environ["REDASH_DATABASE_URL"]
    server, _, name = url.rpartition("/")
    engine = create_engine(server + "/postgres", isolation_level="AUTOCOMMIT")
    try:
        with engine.connect() as conn:
            conn.execute(text('DROP DATABASE IF EXISTS "{}"'.format(name)))
            conn.execute(text('CREATE DATABASE "{}"'.format(name)))
    finally:
        engine.dispose()


def get_test_app():
    global _app
    if _app is None:
        from sqlalchemy.orm import configure_mappers

        if _worker:
            create_worker_database()
        app = create_app()
        app.config["TESTING"] = True
        request_started.connect(forget_login_user_at_request_start, app)
        with app.app_context():
            configure_mappers()
            db.drop_all()
            db.create_all()
        _app = app
    return _app


def reset_tables():
    db.session.rollback()
    tables = ", ".join('"{}"'.format(name) for name in db.metadata.tables)
    db.session.execute(db.text("TRUNCATE {} RESTART IDENTITY CASCADE".format(tables)))
    db.session.commit()


class BaseTestCase(TestCase):
    def setUp(self):
        self.app = get_test_app()
        self.db = db
        limiter.enabled = False
        self.app_ctx = self.app.app_context()
        self.app_ctx.push()
        db.session.close()
        reset_tables()
        self.factory = Factory()
        self.client = self.app.test_client()

    def tearDown(self):
        db.session.remove()
        self.app_ctx.pop()
        redis_connection.flushdb()

    def make_request(
        self,
        method,
        path,
        org=None,
        user=None,
        data=None,
        is_json=True,
        follow_redirects=False,
    ):
        if user is None:
            user = self.factory.user

        if org is None:
            org = self.factory.org

        if org is not False:
            path = "/{}{}".format(org.slug, path)

        if user:
            authenticate_request(self.client, user)

        method_fn = getattr(self.client, method.lower())
        headers = {}

        if data and is_json:
            data = json_dumps(data)

        if is_json:
            content_type = "application/json"
        else:
            content_type = None

        response = method_fn(
            path,
            data=data,
            headers=headers,
            content_type=content_type,
            follow_redirects=follow_redirects,
        )
        return response

    def get_request(self, path, org=None, headers=None, client=None):
        if org:
            path = "/{}{}".format(org.slug, path)

        if client is None:
            client = self.client
        return client.get(path, headers=headers)

    def post_request(self, path, data=None, org=None, headers=None):
        if org:
            path = "/{}{}".format(org.slug, path)

        return self.client.post(path, data=data, headers=headers)

    def assertResponseEqual(self, expected, actual):
        for k, v in expected.items():
            if isinstance(v, datetime.datetime) or isinstance(actual[k], datetime.datetime):
                continue

            if isinstance(v, list):
                continue

            if isinstance(v, dict):
                self.assertResponseEqual(v, actual[k])
                continue

            self.assertEqual(
                v,
                actual[k],
                "{} not equal (expected: {}, actual: {}).".format(k, v, actual[k]),
            )
