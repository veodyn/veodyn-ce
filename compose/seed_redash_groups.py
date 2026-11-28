from __future__ import annotations

SERVICE_GROUP_PERMISSIONS = sorted(
    [
        "create_query",
        "execute_query",
        "list_dashboards",
        "list_data_sources",
        "view_query",
    ]
)


def group_refusal(match_types: list[str], name: str, builtin_type: str) -> str | None:
    if len(match_types) > 1:
        return (
            f"{len(match_types)} groups in this organisation are named {name!r}. Group names are "
            "not unique in Redash, so there is no way to tell which one VEODYN_SERVICE_GROUP "
            "meant, and this step rewrites the group's whole permission list. Rename or delete "
            "the duplicates, or set VEODYN_SERVICE_GROUP to a name that is free, then seed again."
        )
    if match_types and match_types[0] == builtin_type:
        return (
            f"the group named {name!r} is one of Redash's BUILTIN groups. This step would replace "
            "its permissions with the service account's five, which on the admin group leaves the "
            "organisation with nobody able to administer it and on the default group strips every "
            "ordinary user. Set VEODYN_SERVICE_GROUP to a name of its own (the default is "
            "veodyn-service) and seed again."
        )
    return None
