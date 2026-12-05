import datetime

from mock import patch

from redash import models
from redash.models import db
from redash.tasks.queries.maintenance import cleanup_query_results
from redash.utils import utcnow
from tests import BaseTestCase


class TestCleanupQueryResults(BaseTestCase):
    def setUp(self):
        super().setUp()
        two_weeks_ago = utcnow() - datetime.timedelta(days=14)
        self.in_use = self.factory.create_query_result(retrieved_at=two_weeks_ago)
        self.factory.create_query(latest_query_data=self.in_use)
        self.recent = self.factory.create_query_result()
        self.stale = [self.factory.create_query_result(retrieved_at=two_weeks_ago) for _ in range(2)]
        db.session.commit()

    def remaining_ids(self):
        db.session.expire_all()
        return {result.id for result in models.QueryResult.query.all()}

    def test_deletes_only_stale_results_no_query_points_at(self):
        with patch("redash.settings.QUERY_RESULTS_CLEANUP_COUNT", 100):
            cleanup_query_results()

        self.assertEqual({self.in_use.id, self.recent.id}, self.remaining_ids())

    def test_deletes_no_more_than_the_cleanup_count(self):
        with patch("redash.settings.QUERY_RESULTS_CLEANUP_COUNT", 1):
            cleanup_query_results()

        self.assertEqual(3, len(self.remaining_ids()))
