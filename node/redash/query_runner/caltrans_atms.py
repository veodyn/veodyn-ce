from datetime import datetime, timezone

import requests

from redash.query_runner import register
from redash.query_runner.caltrans_atms_parse import parse_webinit, parse_webupdate
from redash.query_runner.caltrans_atms_rows import (
    RESOURCE_COLUMN_TYPES,
    RESOURCE_COLUMNS,
    reading_row,
)
from redash.query_runner.connector_base import (
    REQUEST_HEADERS,
    BaseResourceRunner,
    build_configuration_schema,
    serialize_result,
)
from redash.query_runner.connector_tables import to_fixed_table
from redash.query_runner.connector_validation import (
    parse_object_query,
    require_configured,
)

DEFAULT_BASE_URL = "https://cwwp2.dot.ca.gov/data/d7/atms"


class CaltransATMS(BaseResourceRunner):
    resources = {
        "stations": {
            "doc_params": ["limit (optional integer): truncate the returned station list"],
            "doc_returns": [
                "vds_id: string",
                "name: string",
                "route: string",
                "direction: string",
                "postmile: float",
                "lon: float",
                "lat: float",
            ],
            "example": '{"resource": "stations"}',
        },
        "readings": {
            "doc_params": ["(no params: full district feed)"],
            "doc_returns": [
                "vds_id: string",
                'status: string ("ok" | "no_data")',
                "color_code: string (raw Caltrans code; undocumented values surface as no_data, never guessed)",
                "speed_mph: float (Caltrans' own value, verbatim)",
                "volume_per_30s: integer",
                "good_lanes_pct: float",
                "observed_at: datetime (this connector's own fetch time, not an upstream timestamp)",
            ],
            "example": '{"resource": "readings"}',
        },
    }
    default_resource = "stations"
    noop_query = '{"resource": "stations", "params": {"limit": 1}}'

    @classmethod
    def name(cls):
        return "Caltrans ATMS"

    @classmethod
    def type(cls):
        return "caltrans_atms"

    @classmethod
    def configuration_schema(cls):
        return build_configuration_schema(
            {
                "base_url": {
                    "type": "string",
                    "title": "Caltrans District ATMS Base URL",
                    "description": "The directory serving webinit.txt/webupdate.txt for one district.",
                    "default": DEFAULT_BASE_URL,
                },
            },
            required=["base_url"],
        )

    def __init__(self, configuration):
        super().__init__(configuration)
        self.base_url = self.configuration.get("base_url", DEFAULT_BASE_URL).rstrip("/")

    def run_query(self, query, user):
        error = require_configured(self.type(), base_url=self.base_url)
        if error:
            return None, error

        config, params, error = parse_object_query(query)
        if error:
            return None, error

        resource = config.get("resource") or self.default_resource
        if resource not in self.resources:
            available = ", ".join(sorted(self.resources))
            return None, f"Unknown resource {resource!r}. Available resources: {available}"

        try:
            records, raw = self._fetch(resource, params)
        except Exception as e:
            return None, f"{self.name()} request failed: {e}"

        pubsub_channel = config.get("pubsub_channel", "")
        if pubsub_channel:
            self._publish_to_redis(pubsub_channel, resource, params, raw)

        columns, rows = to_fixed_table(RESOURCE_COLUMNS[resource], RESOURCE_COLUMN_TYPES[resource], records)
        return serialize_result(columns, rows), None

    def _get(self, filename):
        resp = requests.get(
            f"{self.base_url}/{filename}",
            headers=REQUEST_HEADERS,
            timeout=self.timeout,
        )
        resp.raise_for_status()
        return resp.text

    def _fetch(self, resource, params):
        if resource == "stations":
            text = self._get("webinit.txt")
            records = parse_webinit(text)
            limit = params.get("limit")
            if isinstance(limit, int) and limit >= 0:
                records = records[:limit]
            return records, text

        text = self._get("webupdate.txt")
        observed_at = datetime.now(timezone.utc)
        records = [reading_row(raw, observed_at) for raw in parse_webupdate(text)]
        return records, text


register(CaltransATMS)
