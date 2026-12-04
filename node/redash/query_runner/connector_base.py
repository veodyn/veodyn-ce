import json
import logging
import time
from datetime import date, datetime
from urllib.parse import quote, quote_plus

from redash import __version__
from redash.query_runner import (
    TYPE_FLOAT,
    TYPE_INTEGER,
    TYPE_STRING,
    BaseQueryRunner,
)
from redash.query_runner.connector_validation import parse_object_query

logger = logging.getLogger(__name__)

REQUEST_HEADERS = {"User-Agent": "Redash/{} (Veodyn connectors)".format(__version__.split("-")[0])}

REDACTED = "[redacted]"


def without_secrets(message, secrets):
    forms = {form for secret in secrets for form in (secret, quote(secret, safe=""), quote_plus(secret))}
    for form in sorted(forms, key=len, reverse=True):
        message = message.replace(form, REDACTED)
    return message


def infer_type(value):
    if isinstance(value, bool):
        return TYPE_STRING
    if isinstance(value, int):
        return TYPE_INTEGER
    if isinstance(value, float):
        return TYPE_FLOAT
    return TYPE_STRING


def parse_json_query(query):
    try:
        return json.loads(query), None
    except json.JSONDecodeError as e:
        return None, f"Invalid query JSON: {e}"


def extract_records(payload, record_path=None):
    if record_path is not None:
        current = payload
        for key in record_path:
            if not isinstance(current, dict) or key not in current:
                return []
            current = current[key]
        if not isinstance(current, list):
            return [current] if current else []
        return current

    if isinstance(payload, dict) and "data" in payload:
        raw_rows = payload["data"]
        if not isinstance(raw_rows, list):
            raw_rows = [raw_rows] if raw_rows else []
    elif isinstance(payload, list):
        raw_rows = payload
    else:
        raw_rows = [payload]
    return raw_rows


def to_redash_table(records):
    if not records:
        return [], []

    sample = records[0] if isinstance(records[0], dict) else {"value": records[0]}
    columns = []
    for key, value in sample.items():
        columns.append({"name": key, "friendly_name": key, "type": infer_type(value)})

    rows = []
    for item in records:
        if not isinstance(item, dict):
            item = {"value": item}
        row = {}
        for col in columns:
            val = item.get(col["name"])
            if isinstance(val, (dict, list)):
                val = json.dumps(val, default=str)
            elif isinstance(val, (datetime, date)):
                val = val.isoformat()
            row[col["name"]] = val
        rows.append(row)

    return columns, rows


def serialize_result(columns, rows):
    return {"columns": columns, "rows": rows}


def build_configuration_schema(properties, required=(), secret=(), include_redis=True):
    props = dict(properties)
    props["request_timeout"] = {
        "type": "number",
        "title": "Request Timeout (seconds)",
        "default": 30,
    }
    if include_redis:
        props["redis_url"] = {
            "type": "string",
            "title": "Redis URL for PubSub (optional)",
            "default": "",
        }
    for name in required:
        prop = props.get(name)
        if isinstance(prop, dict) and prop.get("type") == "string" and "minLength" not in prop:
            prop["minLength"] = 1
    schema = {"type": "object", "properties": props, "required": list(required)}
    if secret:
        schema["secret"] = list(secret)
    return schema


class RedisPublisherMixin:
    _redis_client = None

    @property
    def redis_client(self):
        if self._redis_client is None and getattr(self, "redis_url", ""):
            try:
                import redis

                self._redis_client = redis.Redis.from_url(
                    self.redis_url,
                    decode_responses=True,
                    socket_connect_timeout=5,
                )
            except Exception as e:
                logger.warning("Failed to initialize Redis client: %s", e)
        return self._redis_client

    def _publish_to_redis(self, channel, endpoint, params, data):
        client = self.redis_client
        if client is None:
            return

        message = json.dumps(
            {
                "timestamp": int(time.time() * 1000),
                "endpoint": endpoint,
                "params": params,
                "data": data,
            },
            default=str,
        )

        try:
            client.publish(channel, message)
        except Exception as e:
            logger.warning("Redis publish to %s failed: %s", channel, e)


class BaseResourceRunner(RedisPublisherMixin, BaseQueryRunner):
    should_annotate_query = False
    resources = {}
    empty_columns = {}
    default_resource = None

    def __init__(self, configuration):
        super().__init__(configuration)
        self.syntax = "json"
        self.timeout = self.configuration.get("request_timeout", 30)
        self.redis_url = self.configuration.get("redis_url", "")

    def _fetch(self, resource, params):
        raise NotImplementedError

    def _secret_values(self):
        names = self.configuration_schema().get("secret", [])
        values = (self.configuration.get(name) for name in names)
        return [value for value in values if isinstance(value, str) and value]

    def run_query(self, query, user):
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
            return None, without_secrets(f"{self.name()} request failed: {e}", self._secret_values())

        pubsub_channel = config.get("pubsub_channel", "")
        if pubsub_channel:
            self._publish_to_redis(pubsub_channel, resource, params, raw)

        columns, rows = self._table(resource, records)
        return serialize_result(columns, rows), None

    def _table(self, resource, records):
        columns, rows = to_redash_table(records)
        declared = self.empty_columns.get(resource)
        if not rows and not columns and declared:
            columns = [{"name": name, "friendly_name": name, "type": kind} for name, kind in declared.items()]
        return columns, rows

    def get_schema(self, get_stats=False):
        schema = []
        examples = []
        for i, (name, meta) in enumerate(self.resources.items(), start=1):
            schema.append(
                {
                    "name": f"{i}. {name} > params",
                    "columns": list(meta.get("doc_params", [])),
                }
            )
            if meta.get("doc_returns"):
                schema.append(
                    {
                        "name": f"{i}. {name} > returns",
                        "columns": list(meta["doc_returns"]),
                    }
                )
            example = meta.get("example", json.dumps({"resource": name}))
            examples.append(example)
        if examples:
            schema.append({"name": "__ Query Examples __", "columns": examples})
        return schema
