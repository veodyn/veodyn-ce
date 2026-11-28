from tests.test_dataset_profile import TABLE_FACTS, FakeClickHouse, dataset
from veodyn_api.services.dataset_profile_cache import cached_profile, clear_profile_cache


def test_the_cache_answers_the_second_ask_without_a_statement():
    clear_profile_cache()
    client = FakeClickHouse([TABLE_FACTS, [{"n": 1}]])
    one = dataset([("bikes", "Nullable(Int64)")])

    first = cached_profile(client, one)
    second = cached_profile(client, one)

    assert first is second
    assert len(client.statements) == 2


def test_the_cache_evicts_the_oldest_entry_rather_than_growing(monkeypatch):
    clear_profile_cache()
    monkeypatch.setattr("veodyn_api.services.dataset_profile_cache.MAX_CACHED_PROFILES", 2)
    one = dataset([("bikes", "Nullable(Int64)")])

    def profile(table: str) -> FakeClickHouse:
        client = FakeClickHouse([TABLE_FACTS, [{"n": 1}]])
        cached_profile(client, one.model_copy(update={"id": table}))
        return client

    profile("first")
    profile("second")
    profile("third")

    assert len(profile("first").statements) == 2
    assert len(profile("third").statements) == 0


def test_refreshing_a_cached_table_evicts_nobody(monkeypatch):
    clear_profile_cache()
    monkeypatch.setattr("veodyn_api.services.dataset_profile_cache.MAX_CACHED_PROFILES", 2)
    monkeypatch.setattr("veodyn_api.services.dataset_profile_cache.PROFILE_TTL_SECONDS", 0)
    one = dataset([("bikes", "Nullable(Int64)")])

    def profile(table: str) -> FakeClickHouse:
        client = FakeClickHouse([TABLE_FACTS, [{"n": 1}]])
        cached_profile(client, one.model_copy(update={"id": table}))
        return client

    profile("first")
    profile("second")
    profile("second")

    monkeypatch.setattr("veodyn_api.services.dataset_profile_cache.PROFILE_TTL_SECONDS", 300)
    assert len(profile("first").statements) == 0
