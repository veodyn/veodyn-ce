import importlib.util
import os

from sqlalchemy import text

from redash.models import db
from tests import BaseTestCase

MIGRATION_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "migrations",
    "versions",
    "a41d2c8f9b07_index_public_reads_on_events.py",
)


def load_migration():
    spec = importlib.util.spec_from_file_location("migration_a41d2c8f9b07", MIGRATION_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TestEventsPublicReadsIndexMigration(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.migration = load_migration()
        db.session.rollback()
        self.connection = db.engine.connect().execution_options(isolation_level="AUTOCOMMIT")
        self.addCleanup(self.connection.close)
        self.addCleanup(lambda: self.connection.execute(text(self.migration.DROP_INDEX)))

    def state(self):
        return self.migration.index_state(self.connection)

    def test_builds_an_index_matching_what_the_revision_defines(self):
        self.assertEqual(self.state(), "absent")

        self.migration.build_index(self.connection)

        self.assertEqual(self.state(), "valid")

    def test_is_idempotent(self):
        self.migration.build_index(self.connection)
        self.migration.build_index(self.connection)

        self.assertEqual(self.state(), "valid")

    def test_rebuilds_an_index_that_holds_the_name_but_not_the_definition(self):
        self.connection.execute(
            text("CREATE INDEX {} ON events (object_type)".format(self.migration.INDEX_NAME))
        )
        self.assertEqual(self.state(), "mismatched")

        self.migration.build_index(self.connection)

        self.assertEqual(self.state(), "valid")

    def test_refuses_when_the_name_belongs_to_another_table(self):
        self.connection.execute(
            text("CREATE INDEX {} ON api_keys (object_type)".format(self.migration.INDEX_NAME))
        )

        with self.assertRaises(RuntimeError):
            self.migration.build_index(self.connection)

        self.assertEqual(self.state(), "foreign")
