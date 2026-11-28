import logging
import os
from base64 import b64decode
from tempfile import NamedTemporaryFile
from typing import Any, Dict, Optional, Tuple, Type, TypeVar

from redash.query_runner import (
    TYPE_BOOLEAN,
    TYPE_DATETIME,
    TYPE_FLOAT,
    TYPE_INTEGER,
    TYPE_STRING,
    BaseQueryRunner,
    register,
)

try:
    from influxdb_client import InfluxDBClient

    enabled = True
except ImportError:
    enabled = False

logger = logging.getLogger(__name__)

T = TypeVar("T")

TYPES_MAP = {
    "integer": TYPE_INTEGER,
    "long": TYPE_INTEGER,
    "float": TYPE_FLOAT,
    "double": TYPE_FLOAT,
    "boolean": TYPE_BOOLEAN,
    "string": TYPE_STRING,
    "datetime:RFC3339": TYPE_DATETIME,
}


class InfluxDBv2(BaseQueryRunner):
    should_annotate_query = False

    def _get_influx_kwargs(self) -> Dict:
        return {
            "verify_ssl": self.configuration.get("verify_ssl", None),
            "cert_file": self._create_cert_file("cert_File"),
            "cert_key_file": self._create_cert_file("cert_key_File"),
            "cert_key_password": self.configuration.get("cert_key_password", None),
            "ssl_ca_cert": self._create_cert_file("ssl_ca_cert_File"),
        }

    def _create_cert_file(self, key: str) -> str:
        cert_file_name = None

        if self.configuration.get(key, None) is not None:
            with NamedTemporaryFile(mode="w", delete=False) as cert_file:
                cert_bytes = b64decode(self.configuration[key])
                cert_file.write(cert_bytes.decode("utf-8"))
                cert_file_name = cert_file.name

        return cert_file_name

    def _cleanup_cert_files(self, influx_kwargs: Dict) -> None:
        for key in ["cert_file", "cert_key_file", "ssl_ca_cert"]:
            cert_path = influx_kwargs.get(key, None)
            if cert_path is not None and os.path.exists(cert_path):
                os.remove(cert_path)

    @classmethod
    def configuration_schema(cls: Type[T]) -> Dict:
        return {
            "type": "object",
            "properties": {
                "url": {"type": "string", "title": "URL"},
                "org": {"type": "string", "title": "Organization"},
                "token": {"type": "string", "title": "Token"},
                "verify_ssl": {"type": "boolean", "title": "Verify SSL", "default": False},
                "cert_File": {"type": "string", "title": "SSL Client Certificate", "default": None},
                "cert_key_File": {"type": "string", "title": "SSL Client Key", "default": None},
                "cert_key_password": {"type": "string", "title": "Password for SSL Client Key", "default": None},
                "ssl_ca_cert_File": {"type": "string", "title": "SSL Root Certificate", "default": None},
            },
            "order": ["url", "org", "token", "cert_File", "cert_key_File", "cert_key_password", "ssl_ca_cert_File"],
            "required": ["url", "org", "token"],
            "secret": ["token", "cert_File", "cert_key_File", "cert_key_password", "ssl_ca_cert_File"],
            "extra_options": ["verify_ssl", "cert_File", "cert_key_File", "cert_key_password", "ssl_ca_cert_File"],
        }

    @classmethod
    def enabled(cls: Type[T]) -> bool:
        return enabled

    def test_connection(self) -> None:
        try:
            influx_kwargs = self._get_influx_kwargs()
            with InfluxDBClient(
                url=self.configuration["url"],
                token=self.configuration["token"],
                org=self.configuration["org"],
                **influx_kwargs,
            ) as client:
                healthy = client.health()
                if healthy.status == "fail":
                    logger.error("Connection test failed, due to: " f"{healthy.message!r}.")
                    raise Exception("InfluxDB is not healthy. Check logs for more " "information.")
        except Exception:
            raise
        finally:
            self._cleanup_cert_files(influx_kwargs)

    def _get_type(self, type_: str) -> str:
        return TYPES_MAP.get(type_, "string")

    def _get_data_from_tables(self, tables: Any) -> Dict:
        columns = []
        rows = []

        for table in tables:
            for column in table.columns:
                column_entry = {
                    "name": column.label,
                    "type": self._get_type(column.data_type),
                    "friendly_name": column.label.title(),
                }
                if column_entry not in columns:
                    columns.append(column_entry)

            rows.extend([row.values for row in [record for record in table.records]])

        return {"columns": columns, "rows": rows}

    def run_query(self, query: str, user: str) -> Tuple[Optional[str], Optional[str]]:
        data = None
        error = None

        try:
            influx_kwargs = self._get_influx_kwargs()
            with InfluxDBClient(
                url=self.configuration["url"],
                token=self.configuration["token"],
                org=self.configuration["org"],
                **influx_kwargs,
            ) as client:
                logger.debug(f"InfluxDB got query: {query!r}")

                tables = client.query_api().query(query)

                data = self._get_data_from_tables(tables)
        except Exception as ex:
            error = str(ex)
        finally:
            self._cleanup_cert_files(influx_kwargs)

        return data, error


register(InfluxDBv2)
