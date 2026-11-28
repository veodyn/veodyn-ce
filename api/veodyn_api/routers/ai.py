import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from veodyn_api.auth import get_redash_client
from veodyn_api.db import get_db
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.schemas.ai import GenerateSqlIn, GenerateSqlOut
from veodyn_api.services.ai_catalog_grounding import build_grounding
from veodyn_api.services.ai_sql import generate_sql
from veodyn_api.services.clickhouse import get_clickhouse_client
from veodyn_api.services.dataset_profile_cache import cached_profile
from veodyn_api.services.llm import LlmClient, compact_json, get_llm_client
from veodyn_api.services.redash import RedashClient
from veodyn_api.settings import Settings, get_settings

router = APIRouter(prefix="/ai", tags=["ai"])

SettingsDep = Annotated[Settings, Depends(get_settings)]
RedashDep = Annotated[RedashClient, Depends(get_redash_client)]
DbDep = Annotated[Session, Depends(get_db)]
LlmDep = Annotated[LlmClient, Depends(get_llm_client)]


def require_provider(settings: SettingsDep) -> None:
    if not settings.ai_api_key:
        raise ApiError(ErrorId.AI_NOT_CONFIGURED, "AI is not configured on this instance", status_code=503)


def require_relay_key(
    settings: SettingsDep,
    authorization: Annotated[str | None, Header()] = None,
) -> None:
    if not settings.ai_relay_key:
        raise ApiError(ErrorId.AI_NOT_CONFIGURED, "AI is not configured on this instance", status_code=503)

    presented = (authorization or "").removeprefix("Bearer ").strip()
    if not presented or not hmac.compare_digest(presented, settings.ai_relay_key):
        raise ApiError(ErrorId.UNAUTHENTICATED, "the AI relay credential was not accepted", status_code=401)


def require_relay(
    settings: SettingsDep,
    authorization: Annotated[str | None, Header()] = None,
) -> None:
    require_provider(settings)
    require_relay_key(settings, authorization)


RelayDep = Annotated[None, Depends(require_relay)]


def service_key(settings: Settings) -> str:
    if not settings.redash_service_api_key:
        raise ApiError(
            ErrorId.AI_NOT_CONFIGURED,
            "no redash service account is configured, so nothing can be grounded",
            status_code=503,
        )
    return settings.redash_service_api_key


def _profile_block(settings: Settings, redash: RedashClient, table: str) -> str | None:
    if not settings.clickhouse_url:
        return None
    grounding = build_grounding(
        "query", redash=redash, api_key=settings.redash_service_api_key or "", settings=settings
    )
    wanted = table.strip().rpartition(".")[2]
    dataset = next((one for one in grounding.datasets if one.id == wanted), None)
    if dataset is None:
        return None
    profile = cached_profile(get_clickhouse_client(settings), dataset)
    return compact_json(profile.as_prompt_block()) if profile is not None else None


@router.post(
    "/generate-sql",
    response_model=GenerateSqlOut,
    description="""Natural language to one read-only SELECT over the given dataset.

Given the same warehouse profile the interview gets, so the statement is
written against real cardinality and real ranges.""",
)
def post_generate_sql(
    payload: GenerateSqlIn, _: RelayDep, llm: LlmDep, redash: RedashDep, settings: SettingsDep
) -> GenerateSqlOut:
    return generate_sql(llm, payload, profile_block=_profile_block(settings, redash, payload.dataset.table))
