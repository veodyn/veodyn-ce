from dataclasses import replace

import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.tag_stubs import JANE, as_user, auth
from veodyn_api.auth import Identity
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.registry import ObjectType, object_kinds, object_type, register_object_type, restored_registries
from veodyn_api.services import tags as tag_service


@pytest.fixture(autouse=True)
def _registries() -> object:
    with restored_registries():
        yield


def _allow(db: Session, identity: Identity, object_id: str) -> None:
    pass


def _always_refuse(db: Session, identity: Identity, object_id: str) -> None:
    raise ApiError(ErrorId.FORBIDDEN, "gizmos are not yours to label", status_code=403)


def _refuse_as_missing(db: Session, identity: Identity, object_id: str) -> None:
    raise ApiError(ErrorId.CAPTURE_NOT_WATCHABLE, "no such gadget", status_code=404)


GIZMO = ObjectType(
    kind="gizmo",
    not_found=ErrorId.DATASET_NOT_FOUND,
    taggable=True,
    favoritable=True,
    model=None,
    authorize_tag_write=_allow,
)


def test_an_object_type_is_resolved_through_the_registry_not_a_literal() -> None:
    register_object_type(GIZMO)

    assert object_type("gizmo") is GIZMO
    assert object_type("dataset").model is None
    assert object_kinds() == ("dataset", "gizmo")


def test_an_unknown_object_type_is_rejected_rather_than_defaulting() -> None:
    with pytest.raises(ApiError) as raised:
        object_type("nope")

    assert raised.value.error_id is ErrorId.UNKNOWN_OBJECT_TYPE
    assert raised.value.status_code == 404


def test_registering_a_kind_twice_is_the_later_definition() -> None:
    register_object_type(GIZMO)
    replacement = replace(GIZMO, taggable=False)
    register_object_type(replacement)

    assert object_type("gizmo") is replacement
    assert object_kinds().count("gizmo") == 1


@respx.mock
def test_a_registered_kind_reaches_the_tag_handler_rather_than_a_422(api: TestClient) -> None:
    as_user(JANE)
    register_object_type(GIZMO)

    response = api.put("/tags/gizmo/w-1", json={"tags": ["x"]}, headers=auth())

    assert response.status_code == 200
    assert response.json() == {"tags": ["x"]}


@respx.mock
def test_an_unregistered_kind_is_refused_by_the_tag_route_as_a_404(api: TestClient) -> None:
    as_user(JANE)

    response = api.put("/tags/gizmo/w-1", json={"tags": ["x"]}, headers=auth())

    assert response.status_code == 404
    assert response.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"


@respx.mock
def test_a_kind_registered_as_untaggable_cannot_be_tagged(api: TestClient) -> None:
    as_user(JANE)
    register_object_type(replace(GIZMO, taggable=False))

    response = api.put("/tags/gizmo/w-1", json={"tags": ["x"]}, headers=auth())

    assert response.status_code == 404
    assert response.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"


@respx.mock
def test_tag_write_authorization_comes_from_the_descriptor(api: TestClient) -> None:
    as_user(JANE)
    seen: list[str] = []
    register_object_type(replace(GIZMO, authorize_tag_write=lambda db, identity, object_id: seen.append(object_id)))

    api.put("/tags/gizmo/w-1", json={"tags": ["x"]}, headers=auth())

    assert seen == ["w-1"]


@respx.mock
def test_a_kind_whose_authorization_raises_does_not_write(api: TestClient, db: Session) -> None:
    as_user(JANE)
    register_object_type(replace(GIZMO, authorize_tag_write=_always_refuse))

    response = api.put("/tags/gizmo/w-1", json={"tags": ["x"]}, headers=auth())

    assert response.status_code == 403
    assert tag_service.tags_for(db, "default", "gizmo", "w-1") == []


@respx.mock
def test_two_registered_kinds_keep_their_own_authorization(api: TestClient) -> None:
    as_user(JANE)
    register_object_type(GIZMO)
    register_object_type(replace(GIZMO, kind="gadget", authorize_tag_write=_refuse_as_missing))

    refused = api.put("/tags/gizmo/nope", json={"tags": ["x"]}, headers=auth())
    missing = api.put("/tags/gadget/nope", json={"tags": ["x"]}, headers=auth())

    assert refused.status_code == 200
    assert missing.status_code == 404
    assert missing.json()["error"]["id"] == "VEODYN_CAPTURE_NOT_WATCHABLE"


@respx.mock
def test_favorites_lists_one_key_per_registered_favoritable_kind(api: TestClient) -> None:
    as_user(JANE)

    assert api.get("/favorites", headers=auth()).json() == {}

    register_object_type(GIZMO)

    assert api.get("/favorites", headers=auth()).json() == {"gizmo": []}


@respx.mock
def test_a_kind_that_is_not_favoritable_cannot_be_starred(api: TestClient) -> None:
    as_user(JANE)

    response = api.post("/favorites/dataset/anything", headers=auth())

    assert response.status_code == 404
    assert response.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"


@respx.mock
def test_a_favoritable_kind_with_no_row_here_cannot_be_starred(api: TestClient) -> None:
    as_user(JANE)
    register_object_type(GIZMO)

    response = api.post("/favorites/gizmo/w-1", headers=auth())

    assert response.status_code == 404
    assert response.json()["error"]["id"] == "VEODYN_UNKNOWN_OBJECT_TYPE"
