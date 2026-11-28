from typing import Any

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from tests.ai_stubs import FakeLlm
from tests.conftest import REDASH_TEST_URL
from veodyn_api.main import create_app
from veodyn_api.schemas.catalog import DatasetColumnOut, DatasetCoverageOut, DatasetFreshnessOut, DatasetOut
from veodyn_api.services.ai_grounding import GroundedQuery
from veodyn_api.services.llm import compact_json, get_llm_client
from veodyn_api.settings import Settings

RELAY_KEY = "relay-secret"
AUTH = {"authorization": f"Bearer {RELAY_KEY}"}


def mock_data_sources(*named: tuple[int, str]) -> None:
    respx.get(f"{REDASH_TEST_URL}/api/data_sources").mock(
        return_value=httpx.Response(200, json=[{"id": one, "name": name, "type": "clickhouse"} for one, name in named])
    )


QUERIES = (
    GroundedQuery(id=11, name="Speeds by corridor", description="", tags=[], updated_at="2026-07-20"),
    GroundedQuery(id=12, name="Boardings by stop", description="", tags=[], updated_at="2026-07-19"),
)

SPEEDS = DatasetOut(
    id="regional_speeds",
    name="Regional speeds",
    description="Captured from Redash query 11.",
    domain=None,
    schema=[
        DatasetColumnOut(name="captured_at", type="DateTime"),
        DatasetColumnOut(name="speed_mph", type="Float64"),
    ],
    freshness=DatasetFreshnessOut(last_updated_at="2026-07-27T00:00:00Z", status="fresh"),
    coverage=DatasetCoverageOut(start="", end=""),
    row_count=10,
    sources=[],
    tags=[],
    sample_query_id=11,
)


class FakeChatLlm(FakeLlm):
    def __init__(self, *answers: dict[str, Any]) -> None:
        super().__init__(*answers)
        self.transcripts: list[list[dict[str, str]]] = []
        self.schemas: list[dict[str, Any]] = []

    def conversation(
        self, *, system: str, messages: list[dict[str, str]], schema: dict[str, Any], tool_name: str
    ) -> dict[str, Any]:
        self.transcripts.append(messages)
        self.schemas.append(schema)
        return self.structured(system=system, prompt=compact_json(messages), schema=schema, tool_name=tool_name)


def grounding_settings() -> Settings:
    return Settings(redash_url=REDASH_TEST_URL, ai_max_grounded_queries=60)


def build(llm: FakeChatLlm, monkeypatch: pytest.MonkeyPatch, **env: str) -> TestClient:
    monkeypatch.setenv("VEODYN_REDASH_URL", REDASH_TEST_URL)
    monkeypatch.setenv("VEODYN_REDASH_SERVICE_API_KEY", "service-key")
    monkeypatch.setenv("VEODYN_AI_RELAY_KEY", RELAY_KEY)
    monkeypatch.setenv("VEODYN_AI_API_KEY", "model-key")
    for name, value in env.items():
        monkeypatch.setenv(name, value)

    from veodyn_api.settings import get_settings

    get_settings.cache_clear()
    app = create_app()
    app.dependency_overrides[get_llm_client] = lambda: llm
    return TestClient(app, raise_server_exceptions=False)
