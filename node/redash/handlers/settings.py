from flask import request
from flask_restful import abort

from redash.handlers.base import BaseResource
from redash.models import Organization, db
from redash.permissions import lock_org_admin_state, require_admin
from redash.settings.organization import settings as org_settings

AUTH_SETTING_PREFIX = "auth_"


def get_settings_with_defaults(defaults, org):
    values = org.settings.get("settings", {})
    settings = {}

    for setting, default_value in defaults.items():
        current_value = values.get(setting)
        if current_value is None and default_value is None:
            continue

        if current_value is None:
            settings[setting] = default_value
        else:
            settings[setting] = current_value

    settings["auth_google_apps_domains"] = org.google_apps_domains

    return settings


def changed_auth_settings(org, new_values):
    current = get_settings_with_defaults(org_settings, org)

    return sorted(
        key for key, value in new_values.items() if key.startswith(AUTH_SETTING_PREFIX) and value != current.get(key)
    )


class OrganizationSettings(BaseResource):
    @require_admin
    def get(self):
        settings = get_settings_with_defaults(org_settings, self.current_org)

        return {"settings": settings}

    @require_admin
    def post(self):
        new_values = request.json

        lock_org_admin_state(self.current_org)
        db.session.refresh(self.current_org)

        restricted = changed_auth_settings(self.current_org, new_values)
        if restricted and not self.current_user.has_permission("super_admin"):
            abort(403, message="Only a super admin can change: {}.".format(", ".join(restricted)))

        if self.current_org.settings.get("settings") is None:
            self.current_org.settings["settings"] = {}

        previous_values = {}
        for k, v in new_values.items():
            if k == "auth_google_apps_domains":
                previous_values[k] = self.current_org.google_apps_domains
                self.current_org.settings[Organization.SETTING_GOOGLE_APPS_DOMAINS] = v
            else:
                previous_values[k] = self.current_org.get_setting(k, raise_on_missing=False)
                self.current_org.set_setting(k, v)

        db.session.add(self.current_org)
        db.session.commit()

        self.record_event(
            {
                "action": "edit",
                "object_id": self.current_org.id,
                "object_type": "settings",
                "new_values": new_values,
                "previous_values": previous_values,
            }
        )

        settings = get_settings_with_defaults(org_settings, self.current_org)

        return {"settings": settings}
