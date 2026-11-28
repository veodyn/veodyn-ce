import json
import subprocess
import sys
import textwrap
from pathlib import Path
from typing import Any

import pytest

from tests.ce_imports import PACKAGE, ce_python_files, ce_test_files, module_file, module_name, resolved_imports

API_DIR = PACKAGE.parent
ALLOWLIST = Path(__file__).parent / "ce_module_allowlist.json"

EE_PATH_PREFIXES = ("/kpis", "/reports", "/public", "/admin/shared-links", "/ai/digest", "/ai/outline")

CE_PUBLIC_PATHS = frozenset({"/public/feeds/{slug}", "/public/feeds/{slug}/{file_name}"})
EE_SCHEMA_PREFIXES = ("Kpi", "Report", "SharedLink", "Public", "Digest", "Outline", "Annotation")


def allowlist() -> dict[str, Any]:
    loaded: dict[str, Any] = json.loads(ALLOWLIST.read_text())
    return loaded


def test_no_ce_module_imports_a_moved_module() -> None:
    moved = set(allowlist()["moved"])
    offences = [
        f"{path.relative_to(API_DIR)}: imports {name}"
        for path in [*ce_python_files(), *ce_test_files()]
        for name in sorted(resolved_imports(path))
        if name in moved
    ]

    assert offences == []


def test_the_import_graph_check_can_see_an_offending_import(tmp_path: Path) -> None:
    moved = sorted(allowlist()["moved"])[0]
    offender = tmp_path / "offender.py"
    offender.write_text(f"from {moved} import something\n")

    assert moved in resolved_imports(offender)


def test_the_ce_module_list_matches_the_committed_allowlist_exactly() -> None:
    assert sorted(str(path.relative_to(PACKAGE)) for path in ce_python_files()) == allowlist()["retained"]


def test_every_moved_module_is_really_gone_from_this_package() -> None:
    still_here = [module for module in allowlist()["moved"] if module_file(module) is not None]

    assert still_here == []


def test_the_two_allowlist_halves_do_not_overlap() -> None:
    retained_modules = {module_name(PACKAGE / relative) for relative in allowlist()["retained"]}

    assert retained_modules & set(allowlist()["moved"]) == set()


PROBE = textwrap.dedent(
    """
    import importlib.abc
    import importlib.machinery
    import json
    import sys


    class Blocked(importlib.abc.MetaPathFinder):
        def find_spec(self, fullname, path=None, target=None):
            if fullname == "veodyn_enterprise" or fullname.startswith("veodyn_enterprise."):
                raise ImportError("veodyn_enterprise is not installed in this interpreter")
            return None


    sys.meta_path.insert(0, Blocked())

    from veodyn_api.main import create_app

    app = create_app()
    print(
        json.dumps(
            {
                "paths": sorted(app.openapi()["paths"]),
                "enterprise_modules_loaded": sorted(
                    name for name in sys.modules if name.startswith("veodyn_enterprise")
                ),
                "moved_modules_loaded": sorted(name for name in sys.modules if name in set(json.loads(sys.argv[1]))),
            }
        )
    )
    """
)


def run_probe() -> dict[str, Any]:
    completed = subprocess.run(
        [sys.executable, "-c", PROBE, json.dumps(allowlist()["moved"])],
        capture_output=True,
        text=True,
        cwd=str(API_DIR),
    )
    assert completed.returncode == 0, f"the community app did not start without the pack:\n{completed.stderr}"
    loaded: dict[str, Any] = json.loads(completed.stdout)
    return loaded


def test_the_ce_app_starts_with_the_pack_uninstalled() -> None:
    result = run_probe()

    assert result["paths"], "the app built no routes at all"
    assert result["enterprise_modules_loaded"] == []
    assert result["moved_modules_loaded"] == []


def test_the_probe_can_tell_a_started_app_from_a_crashed_one() -> None:
    completed = subprocess.run(
        [sys.executable, "-c", "import veodyn_api.routers.kpis"],
        capture_output=True,
        text=True,
        cwd=str(API_DIR),
    )

    assert completed.returncode != 0
    assert "ModuleNotFoundError" in completed.stderr


def openapi() -> dict[str, Any]:
    schema: dict[str, Any] = json.loads((API_DIR / "openapi.json").read_text())
    return schema


def test_the_ce_openapi_names_no_ee_path() -> None:
    schema = openapi()

    named = [path for path in schema["paths"] if path.startswith(EE_PATH_PREFIXES) and path not in CE_PUBLIC_PATHS]
    assert named == []
    assert "/tags/{object_type}/{object_id}" in schema["paths"]
    assert CE_PUBLIC_PATHS <= schema["paths"].keys()


def test_the_ce_openapi_names_no_ee_schema_key() -> None:
    schema = openapi()
    named = [key for key in schema["components"]["schemas"] if key.startswith(EE_SCHEMA_PREFIXES)]

    assert named == []


@pytest.mark.parametrize("artifact", ["openapi.json"])
def test_the_committed_artifact_is_what_the_generator_produces(artifact: str) -> None:
    dumped = subprocess.run(
        [sys.executable, "-m", "veodyn_api.openapi"],
        check=True,
        capture_output=True,
        text=True,
        cwd=str(API_DIR),
    ).stdout

    assert dumped == (API_DIR / artifact).read_text(), (
        f"{artifact} is stale: regenerate with `uv run python -m veodyn_api.openapi > openapi.json`"
    )
