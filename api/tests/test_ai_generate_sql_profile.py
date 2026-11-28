from collections.abc import Iterator

import httpx
import pytest
import respx
from sqlalchemy.orm import Session

from tests.ai_stubs import FakeLlm
from tests.test_ai_routes import AUTH, DATASET, GENERATED, build
from veodyn_api.services.ai_catalog_grounding import clear_grounding_cache
from veodyn_api.services.dataset_profile_cache import clear_profile_cache

WAREHOUSE = "http://clickhouse.test"
PROFILE_MARK = "What this table currently holds"

REGISTRY = [{"query_id": 11, "table_name": "historical.regional_speeds", "query_name": "Regional speeds"}]
COLUMNS = [{"database": "historical", "table": "regional_speeds", "name": "speed_mph", "type": "Float64"}]
TABLES = [{"database": "historical", "name": "regional_speeds", "total_rows": 900}]
SPAN = [{"start": "2026-07-01 00:00:00.000", "end": "2026-07-30 14:05:00.000"}]
TABLE_FACTS = [
    {
        "rows": 900,
        "snapshots": 12,
        "first_at": "2026-07-01 00:00:00.000",
        "last_at": "2026-07-30 14:05:00.000",
        "latest_rows": 317,
    }
]
SNAPSHOT_FACTS = [
    {"n": 317, "speed_mph__nulls": 0, "speed_mph__distinct": 88, "speed_mph__low": "3", "speed_mph__high": "67"}
]


@pytest.fixture
def llm() -> FakeLlm:
    return FakeLlm()


@pytest.fixture(autouse=True)
def _clear_caches() -> Iterator[None]:
    clear_grounding_cache()
    clear_profile_cache()
    yield
    clear_grounding_cache()
    clear_profile_cache()


def warehouse_answers() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        sql = request.content.decode()
        for marker, rows in (
            ("_catalog", REGISTRY),
            ("system.columns", COLUMNS),
            ("system.tables", TABLES),
            ("AS snapshots", TABLE_FACTS),
            ("count() AS n", SNAPSHOT_FACTS),
            ("min(captured_at)", SPAN),
        ):
            if marker in sql:
                return httpx.Response(200, json={"data": rows})
        return httpx.Response(500, text=f"unrouted statement: {sql}")

    respx.post(WAREHOUSE).mock(side_effect=handler)


@respx.mock
def test_the_prompt_bar_is_told_what_the_table_currently_holds(
    db: Session, llm: FakeLlm, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = build(db, llm, monkeypatch, VEODYN_CLICKHOUSE_URL=WAREHOUSE)
    warehouse_answers()
    llm.answers.append(GENERATED)

    response = api.post("/ai/generate-sql", json={"prompt": "average speed", "dataset": DATASET}, headers=AUTH)

    assert response.status_code == 200
    prompt = llm.prompts[0]
    assert PROFILE_MARK in prompt
    assert '"latestSnapshotRows":317' in prompt
    assert '"max":"67"' in prompt


@respx.mock
def test_a_table_the_catalog_does_not_have_costs_the_request_its_profile_and_nothing_else(
    db: Session, llm: FakeLlm, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = build(db, llm, monkeypatch, VEODYN_CLICKHOUSE_URL=WAREHOUSE)
    warehouse_answers()
    forged = {"table": "regional_speeds_secret", "columns": DATASET["columns"]}
    llm.answers.append({"sql": "SELECT avg(speed_mph) FROM regional_speeds_secret", "rationale": "averages"})

    response = api.post("/ai/generate-sql", json={"prompt": "average speed", "dataset": forged}, headers=AUTH)

    assert response.status_code == 200
    assert PROFILE_MARK not in llm.prompts[0]


@respx.mock
def test_an_instance_with_no_redash_service_account_still_gets_the_profile(
    db: Session, llm: FakeLlm, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = build(db, llm, monkeypatch, VEODYN_CLICKHOUSE_URL=WAREHOUSE, VEODYN_REDASH_SERVICE_API_KEY="")
    warehouse_answers()
    llm.answers.append(GENERATED)

    response = api.post("/ai/generate-sql", json={"prompt": "average speed", "dataset": DATASET}, headers=AUTH)

    assert response.status_code == 200
    assert PROFILE_MARK in llm.prompts[0]


def test_generate_sql_still_answers_with_no_warehouse_configured(
    db: Session, llm: FakeLlm, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = build(db, llm, monkeypatch)
    llm.answers.append(GENERATED)

    response = api.post("/ai/generate-sql", json={"prompt": "average speed", "dataset": DATASET}, headers=AUTH)

    assert response.status_code == 200
    assert response.json() == GENERATED
    assert PROFILE_MARK not in llm.prompts[0]
