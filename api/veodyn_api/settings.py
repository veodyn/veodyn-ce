from functools import lru_cache
from typing import Literal

from pydantic import PositiveInt, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="VEODYN_", extra="ignore")

    redash_url: str = "http://localhost:5001"
    redash_service_api_key: str = ""
    database_url: str = "postgresql+psycopg://postgres@localhost:15432/veodyn"
    redis_url: str = "redis://localhost:6379/5"
    session_cache_ttl_seconds: int = 30
    recompute_timeout_seconds: int = 30
    job_poll_timeout_seconds: int = 120
    max_failure_backoff_minutes: int = 60
    clickhouse_url: str = ""
    clickhouse_user: str = "default"
    clickhouse_password: str = ""
    clickhouse_database: str = "historical"
    clickhouse_timeout_seconds: float = 10.0
    catalog_stale_after_minutes: int = 60
    feed_validator_url: str = ""

    feed_public_origin: str = ""

    publish_attempt_retention_days: PositiveInt | None = None

    extra_modules: str = ""

    posthog_key: str = ""
    posthog_host: str = ""
    disable_telemetry: bool = False

    reports_require_separate_approver: bool = True
    report_snapshot_timeout_seconds: int = 120

    ai_relay_key: str = ""
    ai_api_key: str = ""
    ai_base_url: str = "https://api.anthropic.com"
    ai_model: str = "claude-sonnet-5"
    ai_temperature: float | None = None
    ai_timeout_seconds: float = 90.0
    ai_max_output_tokens: int = 8192
    ai_max_grounded_queries: int = 250
    ai_digest_cache_seconds: int = 600
    ai_token_secret: str = ""
    ai_token_secret_previous: str = ""
    ai_provider: Literal["anthropic", "foundry"] = "anthropic"
    ai_foundry_resource: str = ""
    ai_chat_model: str = ""
    ai_chat_max_output_tokens: int = 16000

    @field_validator("publish_attempt_retention_days", mode="before")
    @classmethod
    def _a_blank_retention_keeps_every_attempt(cls, value: object) -> object:
        return None if isinstance(value, str) and not value.strip() else value


@lru_cache
def get_settings() -> Settings:
    return Settings()
