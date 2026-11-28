import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.test_domains import TRANSIT_TAG, USER, as_user, domains_api, tagged, warehouse_catalog
from veodyn_api.registry import DatasetSource, register_dataset_source_provider, restored_registries

__all__ = ["domains_api"]


@respx.mock
def test_a_shadowed_table_is_served_under_the_id_the_catalog_uses(domains_api: TestClient, db: Session) -> None:
    as_user(USER)
    tagged(queries=[{"id": 21, "name": "Road events", "tags": [TRANSIT_TAG]}], dashboards=[])
    warehouse_catalog([{"table_name": "historical._road_events_ingested"}])
    view = DatasetSource(
        table="road_events",
        database="historical",
        name="Road events",
        shadows="_road_events_ingested",
    )
    with restored_registries():
        register_dataset_source_provider(lambda client, database: [view])
        body = domains_api.get("/domains/transit", cookies={"session": "s"}).json()
    assert body["datasetIds"] == ["road_events"]


@respx.mock
def test_a_chained_shadow_resolves_to_the_same_id_the_catalog_uses(domains_api: TestClient, db: Session) -> None:
    as_user(USER)
    tagged(queries=[{"id": 21, "name": "Road events", "tags": [TRANSIT_TAG]}], dashboards=[])
    warehouse_catalog([{"table_name": "historical._road_events_ingested"}])
    mid = DatasetSource(
        table="_road_events_renamed_again",
        database="historical",
        name="Road events",
        shadows="_road_events_ingested",
    )
    final = DatasetSource(
        table="road_events", database="historical", name="Road events", shadows="_road_events_renamed_again"
    )

    with restored_registries():
        register_dataset_source_provider(lambda client, database: [mid, final])
        hub = domains_api.get("/domains/transit", cookies={"session": "s"}).json()
        catalog_response = domains_api.get("/catalog", cookies={"session": "s"}).json()

    assert hub["datasetIds"] == ["road_events"]
    assert [d["id"] for d in catalog_response] == ["road_events"]
    assert hub["datasetIds"] == [d["id"] for d in catalog_response]
