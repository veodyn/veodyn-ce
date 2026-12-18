from veodyn_api.services.redash_payload import auth_headers


def test_session_cookie_carries_its_csrf_token_as_the_header_redash_checks() -> None:
    headers = auth_headers(None, "session=abc; csrf_token=IjEyMyI.sig; other=1")

    assert headers["cookie"] == "session=abc; csrf_token=IjEyMyI.sig; other=1"
    assert headers["x-csrf-token"] == "IjEyMyI.sig"


def test_cookie_without_csrf_token_sends_no_csrf_header() -> None:
    headers = auth_headers(None, "session=abc")

    assert "x-csrf-token" not in headers


def test_api_key_request_sends_no_csrf_header() -> None:
    headers = auth_headers("key123", None)

    assert headers == {"accept": "application/json", "authorization": "Key key123"}


def test_csrf_token_is_matched_by_exact_cookie_name() -> None:
    headers = auth_headers(None, "x_csrf_token=wrong; csrf_token_old=wrong; csrf_token=right")

    assert headers["x-csrf-token"] == "right"


def test_cookie_values_with_json_do_not_break_the_lookup() -> None:
    cookie = 'ph_posthog=%7B%22a%22%3A1%7D; csrf_token="quoted.sig"; session=abc'

    assert auth_headers(None, cookie)["x-csrf-token"] == "quoted.sig"
