from unittest import TestCase

import mock

from redash import __version__
from redash.query_runner.snowflake import Snowflake

PASSWORD = "synthetic-fixture-value-0001"
APPLICATION = "Redash/{} (Snowflake)".format(__version__.split("-")[0])


def connect_kwargs(**configuration):
    runner = Snowflake(
        {
            "account": "acme",
            "user": "reader",
            "password": PASSWORD,
            "warehouse": "wh",
            "database": "db",
            **configuration,
        }
    )
    with mock.patch("redash.query_runner.snowflake.snowflake.connector.connect") as connect:
        runner._get_connection()
    connect.assert_called_once()
    return connect.call_args.kwargs


class TestSnowflakeConnect(TestCase):
    def test_a_configured_region_is_passed_and_names_the_host(self):
        self.assertEqual(
            connect_kwargs(region="eu-central-1"),
            {
                "user": "reader",
                "account": "acme",
                "region": "eu-central-1",
                "host": "acme.eu-central-1.snowflakecomputing.com",
                "application": APPLICATION,
                "password": PASSWORD,
            },
        )

    def test_without_a_region_the_region_is_none_and_the_host_is_global(self):
        self.assertEqual(
            connect_kwargs(),
            {
                "user": "reader",
                "account": "acme",
                "region": None,
                "host": "acme.snowflakecomputing.com",
                "application": APPLICATION,
                "password": PASSWORD,
            },
        )

    def test_the_us_west_default_region_connects_like_no_region(self):
        self.assertEqual(connect_kwargs(region="us-west"), connect_kwargs())

    def test_an_explicit_host_wins_over_the_region(self):
        kwargs = connect_kwargs(region="eu-central-1", host="acme.privatelink.snowflakecomputing.com")
        self.assertEqual(kwargs["host"], "acme.privatelink.snowflakecomputing.com")
        self.assertEqual(kwargs["region"], "eu-central-1")
