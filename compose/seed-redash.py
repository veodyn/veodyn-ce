#!/usr/bin/env python3
from __future__ import annotations

import os
import secrets
import subprocess
import sys
from pathlib import Path

from seed_redash_groups import SERVICE_GROUP_PERMISSIONS, group_refusal

APP_DIR = "/app"
MANAGE = f"{APP_DIR}/manage.py"
SECRETS_DIR = Path(os.environ.get("VEODYN_SECRETS_DIR", "/run/veodyn"))
FRONTEND_SECRETS_DIR = SECRETS_DIR / "frontend"
SERVICE_SECRETS_DIR = SECRETS_DIR / "service"

if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

ADMIN_EMAIL = os.environ.get("VEODYN_ADMIN_EMAIL", "admin@example.com")
ADMIN_NAME = os.environ.get("VEODYN_ADMIN_NAME", "Veodyn Admin")
SERVICE_EMAIL = os.environ.get("VEODYN_SERVICE_EMAIL", "kpi-service@example.com")
SERVICE_NAME = os.environ.get("VEODYN_SERVICE_NAME", "KPI Service Account")
SERVICE_GROUP = os.environ.get("VEODYN_SERVICE_GROUP", "veodyn-service")
APP_URL = os.environ.get("VEODYN_APP_URL", "http://localhost:3000")


def manage(*args: str) -> None:
    printable: list[str] = []
    redact_next = False
    for arg in args:
        if redact_next:
            printable.append("***")
            redact_next = False
            continue
        printable.append(arg)
        redact_next = arg == "--password"
    print(f"seed-redash: manage.py {' '.join(printable)}", flush=True)
    subprocess.run([MANAGE, *args], check=True)


def new_password() -> str:
    return secrets.token_urlsafe(18)


def write_secret_file(directory: Path, name: str, body: str) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / name
    path.write_text(body)
    path.chmod(0o600)
    return path


def ensure_service_group(models, org):
    matches = models.Group.query.filter(
        models.Group.org == org,
        models.Group.name == SERVICE_GROUP,
    ).all()
    refusal = group_refusal([match.type for match in matches], SERVICE_GROUP, models.Group.BUILTIN_GROUP)
    if refusal is not None:
        raise SystemExit(f"seed-redash: refusing to seed, {refusal}")
    group = matches[0] if matches else None
    if group is None:
        group = models.Group(
            name=SERVICE_GROUP,
            org=org,
            type=models.Group.REGULAR_GROUP,
            permissions=list(SERVICE_GROUP_PERMISSIONS),
        )
        models.db.session.add(group)
        print(f"seed-redash: created group {SERVICE_GROUP}", flush=True)
    elif sorted(group.permissions or []) != SERVICE_GROUP_PERMISSIONS:
        group.permissions = list(SERVICE_GROUP_PERMISSIONS)
        models.db.session.add(group)
        print(f"seed-redash: reset {SERVICE_GROUP} to its expected permissions", flush=True)
    models.db.session.commit()
    return group


def bind_to_service_group(models, service, group) -> None:
    if list(service.group_ids or []) == [group.id]:
        return
    service.group_ids = [group.id]
    models.db.session.add(service)
    models.db.session.commit()
    print(f"seed-redash: moved {SERVICE_EMAIL} into {SERVICE_GROUP} only", flush=True)


def attach_to_data_sources(models, org, group) -> None:
    attached = 0
    for data_source in models.DataSource.query.filter(models.DataSource.org == org):
        if group.id not in data_source.groups:
            data_source.add_group(group)
            attached += 1
    if attached:
        models.db.session.commit()
        print(f"seed-redash: attached {SERVICE_GROUP} to {attached} existing data source(s)", flush=True)


def announce(admin_password: str) -> None:
    line = "=" * 70
    print(f"\n{line}\n  Veodyn is seeded. Sign in at {APP_URL}\n")
    print(f"    email:    {ADMIN_EMAIL}")
    print(f"    password: {admin_password}\n")
    print("  Generated on first boot and shown only here. Set VEODYN_ADMIN_PASSWORD")
    print(f"  before the first `docker compose up` to choose your own.\n{line}\n", flush=True)


def main() -> int:
    SECRETS_DIR.mkdir(parents=True, exist_ok=True)

    manage("database", "create_tables")

    from redash import create_app, models

    app = create_app()
    with app.app_context():
        existing = {user.email for user in models.User.query.all()}

    if ADMIN_EMAIL in existing:
        print(f"seed-redash: admin {ADMIN_EMAIL} already exists", flush=True)
    else:
        password = os.environ.get("VEODYN_ADMIN_PASSWORD") or new_password()
        manage("users", "create_root", ADMIN_EMAIL, ADMIN_NAME, "--password", password)
        if not os.environ.get("VEODYN_ADMIN_PASSWORD"):
            announce(password)

    with app.app_context():
        org = models.Organization.get_by_slug("default")
        service_group_id = ensure_service_group(models, org).id

    if SERVICE_EMAIL in existing:
        print(f"seed-redash: service account {SERVICE_EMAIL} already exists", flush=True)
    else:
        manage("users", "create", SERVICE_EMAIL, SERVICE_NAME, "--password", new_password())

    with app.app_context():
        org = models.Organization.get_by_slug("default")
        group = models.Group.query.filter(models.Group.id == service_group_id).one()
        admin = models.User.query.filter(models.User.email == ADMIN_EMAIL).one()
        service = models.User.query.filter(models.User.email == SERVICE_EMAIL).one()
        bind_to_service_group(models, service, group)
        attach_to_data_sources(models, org, group)
        frontend = write_secret_file(
            FRONTEND_SECRETS_DIR, "frontend.env", f"REDASH_INTERNAL_API_KEY={admin.api_key}\n"
        )
        worker = write_secret_file(
            SERVICE_SECRETS_DIR, "service-account.env", f"VEODYN_REDASH_SERVICE_API_KEY={service.api_key}\n"
        )

    print(f"seed-redash: wrote {frontend} and {worker}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
