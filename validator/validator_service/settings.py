from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="VALIDATOR_", env_file=".env", extra="ignore")

    port: int = 8000

    cache_size: int = 1

    cache_ttl_seconds: float = 3600.0

    static_fetch_timeout_seconds: float = 60.0

    static_archive_max_compressed_bytes: int = 200_000_000

    entity_cache_size: int = 1

    entity_cache_ttl_seconds: float = 900.0

    static_archive_max_uncompressed_bytes: int = 4_000_000_000
