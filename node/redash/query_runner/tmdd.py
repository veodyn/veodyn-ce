import json

from redash.query_runner import register, tmdd_decode
from redash.query_runner.connector_base import (
    BaseResourceRunner,
    build_configuration_schema,
    serialize_result,
)
from redash.query_runner.connector_tables import to_fixed_table
from redash.query_runner.connector_validation import (
    parse_object_query,
    require_configured,
)
from redash.query_runner.tmdd_config import (
    ALLOWED_PARAMS,
    CONFIGURATION_PROPERTIES,
    DEFAULT_MAX_RECORDS,
    DEFAULT_MAX_RESPONSE_MB,
    DEFAULT_MESSAGE_TYPE_ID,
    DEFAULT_MESSAGE_TYPE_VERSION,
    NOOP_RESOURCE,
    PARAM_DOCS,
    REQUIRED_FIELDS,
    RESOURCE_RETURNS,
    SECRET_FIELDS,
    SUPPORTED_VERSION,
    positive_number,
    validate_params,
)
from redash.query_runner.tmdd_request import build_request, unsigned_byte
from redash.query_runner.tmdd_rows import RESOURCE_COLUMN_TYPES, RESOURCE_COLUMNS
from redash.query_runner.tmdd_transport import apply_record_limits, post_soap

__all__ = ["TMDD", "ALLOWED_PARAMS", "SUPPORTED_VERSION", "validate_params"]

NUMBER_FIELDS = (
    (unsigned_byte, "message_type_id", DEFAULT_MESSAGE_TYPE_ID),
    (unsigned_byte, "message_type_version", DEFAULT_MESSAGE_TYPE_VERSION),
    (positive_number, "max_response_mb", DEFAULT_MAX_RESPONSE_MB),
    (positive_number, "max_records", DEFAULT_MAX_RECORDS),
)


class TMDD(BaseResourceRunner):
    resources = {
        name: {
            "doc_params": [PARAM_DOCS[param] for param in sorted(ALLOWED_PARAMS.get(name, ()))],
            "doc_returns": returns,
            "example": json.dumps({"resource": name}),
        }
        for name, returns in RESOURCE_RETURNS.items()
    }

    noop_query = json.dumps({"resource": NOOP_RESOURCE, "params": {"limit": 1}})

    @classmethod
    def name(cls):
        return "TMDD Center-to-Center"

    @classmethod
    def type(cls):
        return "tmdd"

    @classmethod
    def enabled(cls):
        try:
            import defusedxml.ElementTree  # noqa: F401
        except ImportError:
            return False
        return True

    @classmethod
    def configuration_schema(cls):
        return build_configuration_schema(
            CONFIGURATION_PROPERTIES,
            required=REQUIRED_FIELDS,
            secret=SECRET_FIELDS,
        )

    def __init__(self, configuration):
        super().__init__(configuration)
        self.config_error = (
            require_configured(
                self.name(),
                endpoint_url=self.configuration.get("endpoint_url"),
                organization_id=self.configuration.get("organization_id"),
            )
            or self._credential_error()
            or self._version_error()
            or self._number_error()
        )

    def _credential_error(self):
        username = (self.configuration.get("username") or "").strip()
        password = self.configuration.get("password") or ""
        if bool(username) == bool(password):
            return None
        return (
            f"{self.name()}: 'username' and 'password' must be configured together. "
            "The authentication block is optional, but user-id and password are both "
            "mandatory once it is present, so half a credential can only build a request "
            "the center's own schema rejects. Leave both empty for a center that wants none."
        )

    def _version_error(self):
        version = (self.configuration.get("tmdd_version") or SUPPORTED_VERSION).strip()
        if version == SUPPORTED_VERSION:
            return None
        return (
            f"{self.name()}: unsupported TMDD version {version!r}. "
            f"This connector implements v{SUPPORTED_VERSION} only."
        )

    def _number_error(self):
        for check, field, default in NUMBER_FIELDS:
            try:
                check(field, self.configuration.get(field), default)
            except ValueError as e:
                return f"{self.name()}: {e}"
        return None

    def run_query(self, query, user):
        if self.config_error:
            return None, self.config_error

        config, params, error = parse_object_query(query)
        if error:
            return None, error

        resource = config.get("resource")
        error = validate_params(self.name(), resource, params)
        if error:
            return None, error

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

    def _fetch(self, resource, params):
        body = build_request(resource, self.configuration, params)
        raw, text = post_soap(self.configuration, body, self.timeout)
        records = tmdd_decode.decode(resource, raw)
        return apply_record_limits(resource, records, self.configuration, params), text


register(TMDD)
