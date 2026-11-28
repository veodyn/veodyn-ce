from __future__ import annotations

from pathlib import Path
from typing import Any

import httpx
import pytest
import respx
from gtfs_rt_validator.api import Mode, StaticLoadError

from validator_service import fetch
from validator_service.fetch import StaticFetchError, download, fetch_and_prepare

URL = "https://example.org/gtfs.zip"
MAX_BYTES = 10_000_000


@respx.mock
def test_fetch_and_prepare_downloads_then_calls_prepare_feed(monkeypatch: pytest.MonkeyPatch) -> None:
    respx.get(URL).mock(return_value=httpx.Response(200, content=b"pretend-zip-bytes"))

    captured: dict[str, Any] = {}

    def fake_prepare_feed(path: Path, *, mode: Mode, ignore_shapes: bool = False) -> str:
        captured["path"] = path
        captured["mode"] = mode
        captured["bytes"] = path.read_bytes()
        return "prepared-feed"

    monkeypatch.setattr(fetch, "prepare_feed", fake_prepare_feed)

    result = fetch_and_prepare(URL, timeout=5.0, max_bytes=MAX_BYTES)

    assert result == "prepared-feed"
    assert captured["mode"] is Mode.MODERN
    assert captured["bytes"] == b"pretend-zip-bytes"
    assert not captured["path"].exists(), "the temporary archive must be cleaned up"


@respx.mock
def test_fetch_failure_raises_static_fetch_error() -> None:
    respx.get(URL).mock(side_effect=httpx.ConnectError("connection refused"))

    with pytest.raises(StaticFetchError):
        fetch_and_prepare(URL, timeout=5.0, max_bytes=MAX_BYTES)


@respx.mock
def test_http_error_status_raises_static_fetch_error() -> None:
    respx.get(URL).mock(return_value=httpx.Response(404))

    with pytest.raises(StaticFetchError):
        fetch_and_prepare(URL, timeout=5.0, max_bytes=MAX_BYTES)


@respx.mock
def test_unloadable_archive_raises_static_fetch_error(monkeypatch: pytest.MonkeyPatch) -> None:
    respx.get(URL).mock(return_value=httpx.Response(200, content=b"not-a-real-zip"))

    def fake_prepare_feed(path: Path, *, mode: Mode, ignore_shapes: bool = False) -> str:
        raise StaticLoadError("not a zip")

    monkeypatch.setattr(fetch, "prepare_feed", fake_prepare_feed)

    with pytest.raises(StaticFetchError):
        fetch_and_prepare(URL, timeout=5.0, max_bytes=MAX_BYTES)


def test_malformed_url_raises_static_fetch_error(tmp_path: Path) -> None:
    with pytest.raises(StaticFetchError):
        download("http://[::1", tmp_path / "gtfs.zip", timeout=5.0, max_bytes=MAX_BYTES)


@respx.mock
def test_download_stops_once_max_bytes_is_exceeded(tmp_path: Path) -> None:
    respx.get(URL).mock(return_value=httpx.Response(200, content=b"x" * 100))

    with pytest.raises(StaticFetchError):
        download(URL, tmp_path / "gtfs.zip", timeout=5.0, max_bytes=10)


@respx.mock
def test_download_within_max_bytes_succeeds(tmp_path: Path) -> None:
    respx.get(URL).mock(return_value=httpx.Response(200, content=b"pretend-zip-bytes"))
    destination = tmp_path / "gtfs.zip"

    download(URL, destination, timeout=5.0, max_bytes=MAX_BYTES)

    assert destination.read_bytes() == b"pretend-zip-bytes"
