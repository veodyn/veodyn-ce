import httpx
import pytest
import respx

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash import RedashClient

REDASH = "http://redash.test"


@pytest.fixture
def client() -> RedashClient:
    return RedashClient(REDASH)


@respx.mock
def test_archive_query_deletes_the_query_and_says_it_archived_it(client: RedashClient) -> None:
    route = respx.delete(f"{REDASH}/api/queries/41").mock(return_value=httpx.Response(200, json={}))

    assert client.archive_query(41, api_key="service-key") is True

    request = route.calls.last.request
    assert request.method == "DELETE"
    assert str(request.url) == f"{REDASH}/api/queries/41"
    assert request.headers["authorization"] == "Key service-key"
    assert request.content == b""


@respx.mock
def test_archive_query_reaches_redash_with_a_credential_on_it(client: RedashClient) -> None:
    route = respx.delete(f"{REDASH}/api/queries/41").mock(return_value=httpx.Response(200, json={}))

    client.archive_query(41, cookie="session=abc")

    headers = route.calls.last.request.headers
    assert "cookie" in headers, "the archive left this service unauthenticated"
    assert headers["cookie"] == "session=abc"
    assert headers["accept"] == "application/json"


@respx.mock
def test_an_already_archived_query_is_a_return_value_not_a_failure(client: RedashClient) -> None:
    respx.delete(f"{REDASH}/api/queries/41").mock(return_value=httpx.Response(404, json={"message": "not found"}))

    assert client.archive_query(41, api_key="k") is False


@respx.mock
def test_an_archive_answered_with_a_5xx_is_reported_as_redash_being_unreachable(client: RedashClient) -> None:
    respx.delete(f"{REDASH}/api/queries/41").mock(return_value=httpx.Response(500, text="boom"))

    with pytest.raises(ApiError) as raised:
        client.archive_query(41, api_key="k")

    assert raised.value.error_id is ErrorId.REDASH_UNREACHABLE
    assert raised.value.status_code == 503
    assert "500" in raised.value.message


@pytest.mark.parametrize("status", [400, 401, 403, 422])
@respx.mock
def test_an_archive_redash_refuses_names_the_query_it_refused(client: RedashClient, status: int) -> None:
    respx.delete(f"{REDASH}/api/queries/41").mock(return_value=httpx.Response(status, json={"message": "no"}))

    with pytest.raises(ApiError) as raised:
        client.archive_query(41, api_key="k")

    assert raised.value.error_id is ErrorId.FEED_ALERT_SYNC_FAILED
    assert raised.value.status_code == 502
    assert "redash refused to archive query 41" in raised.value.message
    assert str(status) in raised.value.message


@respx.mock
def test_a_login_redirect_on_the_archive_is_a_refusal_not_a_success(client: RedashClient) -> None:
    respx.delete(f"{REDASH}/api/queries/41").mock(
        return_value=httpx.Response(302, headers={"location": f"{REDASH}/login"})
    )

    with pytest.raises(ApiError) as raised:
        client.archive_query(41, api_key="k")

    assert raised.value.error_id is ErrorId.FEED_ALERT_SYNC_FAILED
    assert raised.value.status_code == 502
