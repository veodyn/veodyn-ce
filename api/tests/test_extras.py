import sys
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from veodyn_api.extras import load_extra_modules
from veodyn_api.main import create_app
from veodyn_api.registry import empty_registries, object_kinds, restored_registries

PACK = "tests.extras_pack"


@pytest.fixture(autouse=True)
def _unimported_pack() -> Iterator[None]:
    with restored_registries():
        saved = sys.modules.pop(PACK, None)
        try:
            yield
        finally:
            sys.modules.pop(PACK, None)
            if saved is not None:
                sys.modules[PACK] = saved


def test_a_named_module_is_imported_and_its_registrations_land() -> None:
    with empty_registries():
        assert load_extra_modules(PACK) == [PACK]

        assert object_kinds() == ("widget",)


def test_a_module_that_is_installed_but_not_named_does_not_register() -> None:
    with empty_registries():
        assert load_extra_modules("") == []

        assert object_kinds() == ()


def test_a_named_module_that_cannot_be_imported_is_an_error() -> None:
    with pytest.raises(ModuleNotFoundError):
        load_extra_modules("veodyn_api.does_not_exist")


def test_a_failure_inside_a_named_module_is_not_swallowed_either() -> None:
    with pytest.raises(ZeroDivisionError):
        load_extra_modules("tests.extras_broken_pack")


def test_several_modules_are_taken_in_order_and_whitespace_is_ignored() -> None:
    with empty_registries():
        assert load_extra_modules(f" {PACK} ,, tests.extras_pack ") == [PACK, PACK]


def test_the_app_loads_the_modules_the_setting_names(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("VEODYN_EXTRA_MODULES", PACK)
    from veodyn_api.settings import get_settings

    get_settings.cache_clear()

    with empty_registries():
        create_app()

        assert object_kinds() == ("widget",)


def test_the_app_comes_up_with_no_extra_modules_named() -> None:
    with empty_registries():
        assert TestClient(create_app()).get("/health").status_code == 200
