#!/usr/bin/env python3
import json
import os
import sys
from pathlib import Path

import requests

from seed_catalog_fixtures import expand, split_statements, substitute
from seed_catalog_redash import create_dashboards, create_queries, create_sources, find_queries

APP_DIR = "/app"
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

FIXTURES = Path(os.environ.get("VEODYN_FIXTURES_DIR", "/opt/veodyn/fixtures"))
CLICKHOUSE_URL = os.environ.get("REDASH_HISTORICAL_CLICKHOUSE_URL", "http://clickhouse:8123")
CLICKHOUSE_DB = os.environ.get("REDASH_HISTORICAL_CLICKHOUSE_DATABASE", "historical")
SIDECAR_DSN = os.environ.get("VEODYN_SIDECAR_DSN", "postgresql://postgres@postgres/veodyn")
ADMIN_EMAIL = os.environ.get("VEODYN_ADMIN_EMAIL", "admin@example.com")

MARKER_TABLE = f"{CLICKHOUSE_DB}._seed_state"


def log(message):
    print(f"seed-catalog: {message}", flush=True)


def clickhouse(sql):
    response = requests.post(CLICKHOUSE_URL, data=sql.encode("utf-8"), timeout=60)
    if response.status_code != 200:
        raise RuntimeError(f"ClickHouse refused a statement:\n{sql[:400]}\n{response.text.strip()}")
    return response.text


def is_done(component):
    return clickhouse(f"SELECT count() FROM {MARKER_TABLE} FINAL WHERE component = '{component}'").strip() != "0"


def mark_done(component):
    clickhouse(f"INSERT INTO {MARKER_TABLE} (component, at) VALUES ('{component}', now())")


def ensure_clickhouse_schema():
    clickhouse(f"CREATE DATABASE IF NOT EXISTS {CLICKHOUSE_DB}")
    clickhouse(
        f"CREATE TABLE IF NOT EXISTS {MARKER_TABLE} (\n"
        "    component String,\n"
        "    at DateTime('UTC')\n"
        ")\n"
        "ENGINE = ReplacingMergeTree(at)\n"
        "ORDER BY component"
    )
    clickhouse(
        f"CREATE TABLE IF NOT EXISTS {CLICKHOUSE_DB}._catalog (\n"
        "    query_id UInt32,\n"
        "    table_name String,\n"
        "    query_name String,\n"
        "    data_source_id UInt32,\n"
        "    created_at DateTime('UTC'),\n"
        "    updated_at DateTime('UTC')\n"
        ")\n"
        "ENGINE = ReplacingMergeTree(updated_at)\n"
        "ORDER BY query_id"
    )


def load_warehouse(fixture, queries, tokens, schema):
    for spec in fixture["queries"]:
        if not spec.get("captured"):
            continue
        query = queries[spec["key"]]
        qualified = tokens[f"__TABLE_{spec['key']}__"]

        seen = set()
        columns = [
            (schema.sanitize_identifier(name, seen), schema.map_column_type(kind))
            for name, kind in spec["columns"]
        ]
        clickhouse(f"DROP TABLE IF EXISTS {qualified}")
        clickhouse(schema.build_create_table_sql(qualified, columns))
        clickhouse(
            f"INSERT INTO {CLICKHOUSE_DB}._catalog "
            "(query_id, table_name, query_name, data_source_id, created_at, updated_at) VALUES "
            f"({query.id}, '{qualified}', '{spec['name']}', {query.data_source_id}, now(), now())"
        )
        log(f"warehouse table {qualified}")

    rows_sql = substitute((FIXTURES / "historical.sql").read_text(), tokens)
    for statement in split_statements(rows_sql):
        clickhouse(statement)

    for key, table in ((k, v) for k, v in tokens.items() if k.startswith("__TABLE_")):
        count = int(clickhouse(f"SELECT count() FROM {table}").strip())
        if not count:
            raise RuntimeError(f"{table} is empty after loading historical.sql")
        log(f"{table} holds {count} rows")


def apply_sidecar(sql):
    import psycopg2

    connection = psycopg2.connect(SIDECAR_DSN)
    try:
        connection.autocommit = False
        with connection.cursor() as cursor:
            cursor.execute(sql)
        connection.commit()
    finally:
        connection.close()


def main():
    from redash import create_app, models
    from redash.historical import schema
    from redash.query_runner import query_runners
    from redash.utils import gen_query_hash
    from redash.utils.configuration import ConfigurationContainer

    fixture = expand(json.loads((FIXTURES / "catalog.json").read_text()), os.environ)
    ensure_clickhouse_schema()

    app = create_app()
    with app.app_context():
        org = models.Organization.get_by_slug("default")
        if org is None:
            print("seed-catalog: no default organization; run redash-bootstrap first", file=sys.stderr)
            return 1
        admin = models.User.query.filter(models.User.email == ADMIN_EMAIL).one()

        if is_done("catalog"):
            log("catalog already seeded, reusing it")
            queries = find_queries(models, org, fixture)
        else:
            sources = create_sources(models, org, fixture, query_runners, ConfigurationContainer, log)
            queries, visualizations = create_queries(models, org, admin, fixture, sources, gen_query_hash, log)
            create_dashboards(models, org, admin, fixture, visualizations, log)
            mark_done("catalog")

        tokens = {"__ADMIN_USER_ID__": str(admin.id)}
        for spec in fixture["queries"]:
            query = queries[spec["key"]]
            tokens[f"__QID_{spec['key']}__"] = str(query.id)
            if not spec.get("captured"):
                continue
            bare = schema.slugify_query_name(spec["name"], query.id)
            tokens[f"__TABLE_{spec['key']}__"] = f"{CLICKHOUSE_DB}.{bare}"
            tokens[f"__TABLENAME_{spec['key']}__"] = bare

        if is_done("warehouse"):
            log("warehouse already loaded")
        else:
            load_warehouse(fixture, queries, tokens, schema)
            mark_done("warehouse")

        if is_done("sidecar"):
            log("sidecar rows already loaded")
        else:
            apply_sidecar(substitute((FIXTURES / "sidecar.sql").read_text(), tokens))
            mark_done("sidecar")
            log("sidecar rows loaded")

        ee_fixture = os.environ.get("VEODYN_EE_FIXTURE")
        if ee_fixture and not is_done("enterprise"):
            apply_sidecar(substitute(Path(ee_fixture).read_text(), tokens))
            mark_done("enterprise")
            log(f"enterprise rows loaded from {ee_fixture}")

    log("done")
    return 0


if __name__ == "__main__":
    sys.exit(main())
