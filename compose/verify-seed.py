#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

REDASH_URL = os.environ.get("VEODYN_REDASH_URL", "http://server:5000").rstrip("/")
FRONTEND_SECRETS_DIR = Path(os.environ.get("VEODYN_FRONTEND_SECRETS_DIR", "/run/veodyn/frontend"))
SERVICE_SECRETS_DIR = Path(os.environ.get("VEODYN_SERVICE_SECRETS_DIR", "/run/veodyn/service"))
ADMIN_EMAIL = os.environ.get("VEODYN_ADMIN_EMAIL", "admin@example.com")
SERVICE_EMAIL = os.environ.get("VEODYN_SERVICE_EMAIL", "kpi-service@example.com")
API_URL = os.environ.get("VEODYN_API_URL", "http://api:8000").rstrip("/")
EXPECT_EDITION = os.environ.get("VEODYN_EXPECT_EDITION", "")
EXPECT_CATALOG = os.environ.get("VEODYN_EXPECT_CATALOG", "") not in ("", "0", "false")

ENTERPRISE_PROBE_PATH = "/kpis"

EXPECTED_SERVICE_PERMISSIONS = {
    "create_query",
    "execute_query",
    "list_dashboards",
    "list_data_sources",
    "view_query",
}

REQUIRED_ADMIN_PERMISSIONS = {"admin", "super_admin"}


def read_key(directory: Path, filename: str, var: str) -> str:
    path = directory / filename
    if not path.is_file():
        raise SystemExit(f"verify-seed: FAIL {path} does not exist; the seed step never ran")
    for line in path.read_text().splitlines():
        name, _, value = line.partition("=")
        if name == var and value:
            return value
    raise SystemExit(f"verify-seed: FAIL {path} carries no non-empty {var}")


def session(key: str) -> dict:
    request = urllib.request.Request(f"{REDASH_URL}/api/session", headers={"Authorization": f"Key {key}"})
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"verify-seed: FAIL /api/session rejected a seeded key with HTTP {exc.code}") from exc


def describe(permissions: set[str]) -> str:
    return ", ".join(sorted(permissions)) or "(none)"


def check_admin(label: str, key: str) -> list[str]:
    user = session(key).get("user", {})
    email = user.get("email")
    permissions = set(user.get("permissions") or [])
    failures = []
    if email != ADMIN_EMAIL:
        failures.append(f"{label}: key belongs to {email!r}, expected {ADMIN_EMAIL!r}")
    missing = REQUIRED_ADMIN_PERMISSIONS - permissions
    if missing:
        failures.append(f"{label}: is missing {describe(missing)}, so the admin proxy routes would 403")
    if not failures:
        print(f"verify-seed: PASS {label} authenticates as {email} and holds {describe(REQUIRED_ADMIN_PERMISSIONS)}")
    return failures


def check_service(label: str, key: str) -> list[str]:
    user = session(key).get("user", {})
    email = user.get("email")
    permissions = set(user.get("permissions") or [])
    failures = []
    if email != SERVICE_EMAIL:
        failures.append(f"{label}: key belongs to {email!r}, expected {SERVICE_EMAIL!r}")
    missing = EXPECTED_SERVICE_PERMISSIONS - permissions
    if missing:
        failures.append(f"{label}: is missing {describe(missing)}, so veodyn-api would 403 on those calls")
    unexpected = permissions - EXPECTED_SERVICE_PERMISSIONS
    if unexpected:
        failures.append(
            f"{label}: holds {describe(unexpected)}, which veodyn-api never uses. "
            f"Expected exactly {describe(EXPECTED_SERVICE_PERMISSIONS)}. "
            "This usually means the account is in Redash's builtin default group."
        )
    if not failures:
        print(f"verify-seed: PASS {label} authenticates as {email} with exactly {describe(permissions)}")
    return failures


def get_json(url: str, key: str | None = None) -> dict:
    headers = {"Authorization": f"Key {key}"} if key else {}
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.load(response)


def check_catalog(key: str) -> list[str]:
    counts = {}
    for what in ("data_sources", "queries", "dashboards"):
        try:
            payload = get_json(f"{REDASH_URL}/api/{what}", key)
        except (urllib.error.HTTPError, urllib.error.URLError) as exc:
            return [f"catalog: GET /api/{what} failed: {exc}"]
        counts[what] = len(payload) if isinstance(payload, list) else payload.get("count", 0)

    empty = [what for what, count in counts.items() if not count]
    if empty:
        return [
            "catalog: no " + ", ".join(empty) + ". "
            "Run `scripts/dev-stack.sh seed`, or "
            "`docker compose --profile seed run --rm seed-catalog`."
        ]
    print(
        "verify-seed: PASS catalog holds "
        + ", ".join(f"{count} {what.replace('_', ' ')}" for what, count in counts.items())
    )
    return []


def check_edition(expected: str) -> list[str]:
    try:
        schema = get_json(f"{API_URL}/openapi.json")
    except (urllib.error.HTTPError, urllib.error.URLError) as exc:
        return [f"edition: GET {API_URL}/openapi.json failed: {exc}"]

    paths = schema.get("paths") or {}
    has_enterprise = any(path.startswith(ENTERPRISE_PROBE_PATH) for path in paths)
    if expected == "ee" and not has_enterprise:
        return [
            f"edition: expected ee, but {ENTERPRISE_PROBE_PATH} is not in the served schema. "
            "The image carries the pack and nothing registered it: check VEODYN_EXTRA_MODULES."
        ]
    if expected == "ce" and has_enterprise:
        return [
            f"edition: expected ce, but {ENTERPRISE_PROBE_PATH} is served. "
            "This stack is running an enterprise image."
        ]
    print(f"verify-seed: PASS the api serves the {expected} surface ({len(paths)} paths)")
    return []


def main() -> int:
    admin_key = read_key(FRONTEND_SECRETS_DIR, "frontend.env", "REDASH_INTERNAL_API_KEY")
    failures = check_admin("REDASH_INTERNAL_API_KEY", admin_key)
    failures += check_service(
        "VEODYN_REDASH_SERVICE_API_KEY",
        read_key(SERVICE_SECRETS_DIR, "service-account.env", "VEODYN_REDASH_SERVICE_API_KEY"),
    )
    if EXPECT_CATALOG:
        failures += check_catalog(admin_key)
    if EXPECT_EDITION:
        failures += check_edition(EXPECT_EDITION)
    for failure in failures:
        print(f"verify-seed: FAIL {failure}", file=sys.stderr)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
