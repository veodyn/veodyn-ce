import datetime

from redash import models
from redash.models import db
from tests import BaseTestCase

START = datetime.datetime(2026, 1, 1, tzinfo=datetime.timezone.utc)


def day(offset):
    return START + datetime.timedelta(days=offset)


class OrderingCase(BaseTestCase):
    def listed_ids(self, path, order):
        rv = self.make_request("get", "{}?order={}".format(path, order))
        self.assertEqual(200, rv.status_code, rv.json)
        return [item["id"] for item in rv.json["results"]]

    def assert_orders(self, path, expected_by_order, among=None):
        for order, expected in expected_by_order.items():
            with self.subTest(order=order):
                ids = self.listed_ids(path, order)
                if among is not None:
                    ids = [i for i in ids if i in among]
                self.assertEqual([obj.id for obj in expected], ids)

    def star(self, obj, starred_day):
        db.session.add(
            models.Favorite(
                org_id=self.factory.org.id,
                object_type=type(obj).__name__,
                object_id=obj.id,
                user=self.factory.user,
                created_at=day(starred_day),
            )
        )


class TestQueryListOrdering(OrderingCase):
    def setUp(self):
        super().setUp()
        rows = [
            ("beta", "Cid", 2, 1, 3, 0, 600, 0),
            ("Alpha", "Ann", 0, 2, 1, 2, 60, 2),
            ("gamma", "Bob", 1, 0, 2, 1, 3600, 1),
        ]
        self.beta, self.alpha, self.gamma = [self.make_query(*row) for row in rows]
        db.session.commit()

    def make_query(self, name, owner, created, updated, runtime, retrieved, interval, starred):
        result = self.factory.create_query_result(runtime=runtime, retrieved_at=day(retrieved))
        query = self.factory.create_query(
            name=name,
            user=self.factory.create_user(name=owner, email="{}@example.com".format(owner.lower())),
            created_at=day(created),
            updated_at=day(updated),
            schedule={"interval": interval, "until": None, "day_of_week": None, "time": None},
            latest_query_data=result,
        )
        self.star(query, starred)
        return query

    def test_each_query_list_order_sorts_by_its_column(self):
        a, b, g = self.alpha, self.beta, self.gamma
        self.assert_orders(
            "/api/queries",
            {
                "name": [a, b, g],
                "-name": [g, b, a],
                "created_at": [a, g, b],
                "-created_at": [b, g, a],
                "updated_at": [g, b, a],
                "schedule": [a, b, g],
                "-schedule": [g, b, a],
                "runtime": [a, g, b],
                "-runtime": [b, g, a],
                "executed_at": [b, g, a],
                "-executed_at": [a, g, b],
                "created_by": [a, g, b],
                "-created_by": [b, g, a],
            },
        )

    def test_favorites_order_by_when_they_were_starred(self):
        a, b, g = self.alpha, self.beta, self.gamma
        self.assert_orders("/api/queries/favorites", {"starred_at": [b, g, a], "-starred_at": [a, g, b]})

    def test_starred_order_on_a_list_without_favorites_returns_each_query_once(self):
        ids = self.listed_ids("/api/queries", "starred_at")

        self.assertCountEqual([self.alpha.id, self.beta.id, self.gamma.id], ids)


class TestDashboardListOrdering(OrderingCase):
    def setUp(self):
        super().setUp()
        self.beta = self.factory.create_dashboard(name="beta", slug="beta", created_at=day(2))
        self.alpha = self.factory.create_dashboard(name="Alpha", slug="alpha", created_at=day(0))
        self.gamma = self.factory.create_dashboard(name="gamma", slug="gamma", created_at=day(1))
        db.session.flush()
        for dashboard, starred in ((self.beta, 0), (self.alpha, 2), (self.gamma, 1)):
            self.star(dashboard, starred)
        db.session.commit()

    def test_each_dashboard_list_order_sorts_by_its_column(self):
        a, b, g = self.alpha, self.beta, self.gamma
        self.assert_orders(
            "/api/dashboards",
            {"name": [a, b, g], "-name": [g, b, a], "created_at": [a, g, b], "-created_at": [b, g, a]},
        )

    def test_favorite_dashboards_order_by_when_they_were_starred(self):
        a, b, g = self.alpha, self.beta, self.gamma
        self.assert_orders("/api/dashboards/favorites", {"starred_at": [b, g, a], "-starred_at": [a, g, b]})


class TestUserListOrdering(OrderingCase):
    def setUp(self):
        super().setUp()
        groups = [self.factory.create_group(name="g{}".format(i)) for i in range(3)]
        db.session.flush()
        rows = [("beta", 2, 1, groups[2]), ("Alpha", 0, 2, groups[0]), ("gamma", 1, 0, groups[1])]
        self.beta, self.alpha, self.gamma = [self.make_user(*row) for row in rows]
        db.session.commit()

    def make_user(self, name, created, active, group):
        user = self.factory.create_user(
            name=name,
            email="{}@example.com".format(name.lower()),
            created_at=day(created),
            group_ids=[group.id],
        )
        user.active_at = day(active)
        return user

    def test_each_user_list_order_sorts_by_its_column(self):
        a, b, g = self.alpha, self.beta, self.gamma
        mine = {a.id, b.id, g.id}
        self.assert_orders(
            "/api/users",
            {
                "name": [a, b, g],
                "-name": [g, b, a],
                "created_at": [a, g, b],
                "-created_at": [b, g, a],
                "active_at": [g, b, a],
                "-active_at": [a, b, g],
                "groups": [a, g, b],
                "-groups": [b, g, a],
            },
            among=mine,
        )
