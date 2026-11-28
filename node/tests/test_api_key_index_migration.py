import importlib.util
import os
from unittest.mock import patch

from sqlalchemy import text
from sqlalchemy.exc import DatabaseError

from redash.models import ApiKey, db
from tests import BaseTestCase

MIGRATION_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "migrations",
    "versions",
    "c3f81de5a4b2_one_active_api_key_per_object.py",
)


def load_migration():
    spec = importlib.util.spec_from_file_location("migration_c3f81de5a4b2", MIGRATION_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TestOneActiveApiKeyPerObjectMigration(BaseTestCase):
    def setUp(self):
        super().setUp()
        self.migration = load_migration()
        self.connection = db.engine.connect().execution_options(isolation_level="AUTOCOMMIT")
        self.addCleanup(self.connection.close)

    def unmigrated(self):
        db.session.rollback()
        self.connection.execute(text("DROP INDEX IF EXISTS {}".format(self.migration.INDEX_NAME)))

    def duplicate_active_keys(self, count):
        dashboard = self.factory.create_dashboard()
        keys = [self.factory.create_api_key(object=dashboard) for _ in range(count)]
        db.session.commit()
        ids = sorted(key.id for key in keys)
        db.session.close()
        return dashboard, ids

    def active_key_ids(self, dashboard):
        ids = sorted(key.id for key in ApiKey.all_active_for_object(dashboard))
        db.session.close()
        return ids

    def test_reconciles_existing_duplicates_and_builds_an_enforcing_index(self):
        self.unmigrated()
        dashboard, ids = self.duplicate_active_keys(3)

        self.migration.build_unique_index(self.connection)

        self.assertEqual("valid", self.migration.index_state(self.connection))
        self.assertEqual([ids[0]], self.active_key_ids(dashboard))
        self.assertEqual(3, ApiKey.query.filter(ApiKey.id.in_(ids)).count())

    def test_the_index_rejects_a_second_active_key_afterwards(self):
        self.unmigrated()
        dashboard, _ = self.duplicate_active_keys(2)

        self.migration.build_unique_index(self.connection)

        db.session.close()
        with self.assertRaises(DatabaseError):
            self.factory.create_api_key(object=dashboard)
            db.session.commit()
        db.session.rollback()

    def test_re_running_it_changes_nothing(self):
        self.unmigrated()
        dashboard, ids = self.duplicate_active_keys(2)

        self.migration.build_unique_index(self.connection)
        self.migration.build_unique_index(self.connection)

        self.assertEqual("valid", self.migration.index_state(self.connection))
        self.assertEqual([ids[0]], self.active_key_ids(dashboard))

    def test_rebuilds_an_index_a_previous_failed_build_left_invalid(self):
        self.unmigrated()
        dashboard, ids = self.duplicate_active_keys(2)

        with self.assertRaises(DatabaseError):
            self.connection.execute(text(self.migration.CREATE_INDEX))
        self.assertEqual("invalid", self.migration.index_state(self.connection))

        self.migration.build_unique_index(self.connection)

        self.assertEqual("valid", self.migration.index_state(self.connection))
        self.assertEqual([ids[0]], self.active_key_ids(dashboard))

    def create_index(self, definition):
        self.connection.execute(text(definition.format(self.migration.INDEX_NAME)))

    def assertRejectsASecondActiveKey(self, dashboard):
        db.session.close()
        with self.assertRaises(DatabaseError):
            self.factory.create_api_key(object=dashboard)
            db.session.commit()
        db.session.rollback()

    def test_rebuilds_a_valid_index_of_the_right_name_that_is_not_unique(self):
        self.unmigrated()
        dashboard, ids = self.duplicate_active_keys(2)

        self.create_index("CREATE INDEX {} ON api_keys (object_type, object_id) WHERE active")

        self.assertEqual("mismatched", self.migration.index_state(self.connection))

        self.migration.build_unique_index(self.connection)

        self.assertEqual("valid", self.migration.index_state(self.connection))
        self.assertEqual([ids[0]], self.active_key_ids(dashboard))
        self.assertRejectsASecondActiveKey(dashboard)

    def test_rebuilds_a_unique_index_of_the_right_name_over_the_wrong_columns(self):
        self.unmigrated()
        dashboard, ids = self.duplicate_active_keys(2)

        self.create_index("CREATE UNIQUE INDEX {} ON api_keys (id) WHERE active")

        self.assertEqual("mismatched", self.migration.index_state(self.connection))

        self.migration.build_unique_index(self.connection)

        self.assertEqual("valid", self.migration.index_state(self.connection))
        self.assertEqual([ids[0]], self.active_key_ids(dashboard))
        self.assertRejectsASecondActiveKey(dashboard)

    def test_rebuilds_a_unique_index_of_the_right_name_with_the_wrong_predicate(self):
        self.unmigrated()
        dashboard, ids = self.duplicate_active_keys(2)

        self.create_index("CREATE UNIQUE INDEX {} ON api_keys (object_type, object_id) WHERE NOT active")

        self.assertEqual("mismatched", self.migration.index_state(self.connection))

        self.migration.build_unique_index(self.connection)

        self.assertEqual("valid", self.migration.index_state(self.connection))
        self.assertEqual([ids[0]], self.active_key_ids(dashboard))
        self.assertRejectsASecondActiveKey(dashboard)

    def test_refuses_when_the_name_belongs_to_an_index_on_another_table(self):
        self.unmigrated()
        self.duplicate_active_keys(2)

        self.create_index("CREATE UNIQUE INDEX {} ON dashboards (id)")

        self.assertEqual("foreign", self.migration.index_state(self.connection))

        with self.assertRaises(RuntimeError):
            self.migration.build_unique_index(self.connection)

        self.assertEqual("foreign", self.migration.index_state(self.connection))

    def test_refuses_rather_than_leaving_the_constraint_unenforced(self):
        self.unmigrated()
        self.duplicate_active_keys(2)

        with patch.object(self.migration, "DEACTIVATE_DUPLICATES", "SELECT 1"):
            with self.assertRaises(RuntimeError):
                self.migration.build_unique_index(self.connection)

        self.assertEqual("absent", self.migration.index_state(self.connection))
