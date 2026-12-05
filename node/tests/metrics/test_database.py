from mock import ANY, patch

from redash import models
from tests import BaseTestCase


@patch("statsd.StatsClient.timing")
class TestDatabaseMetrics(BaseTestCase):
    def test_db_request_records_statsd_metrics(self, timing):
        self.factory.create_query()
        timing.assert_called_with("db.changes.insert", ANY)

    def test_orm_select_is_recorded_against_its_table(self, timing):
        query = self.factory.create_query()

        models.Query.query.filter(models.Query.id == query.id).all()

        timing.assert_called_with("db.queries.select", ANY)

    def test_joined_select_is_recorded_against_its_leftmost_table(self, timing):
        self.factory.create_query()

        models.Query.all_queries(self.factory.user.group_ids, self.factory.user.id).all()

        timing.assert_called_with("db.queries.select", ANY)

    def test_count_is_recorded_against_the_table_inside_its_subquery(self, timing):
        self.factory.create_query()

        with patch("logging.exception") as logged:
            models.Query.all_queries(self.factory.user.group_ids, self.factory.user.id).count()

        logged.assert_not_called()
        timing.assert_called_with("db.queries.select", ANY)
