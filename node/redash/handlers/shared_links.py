import datetime

from flask_login import current_user, login_required
from sqlalchemy import and_, func, or_

from redash import models
from redash.authentication import current_org
from redash.handlers import routes
from redash.handlers.base import json_response, org_scoped_rule, record_event
from redash.permissions import require_admin
from redash.utils import utcnow

SHARE_TYPES = {
    models.Dashboard.__tablename__: "dashboard",
    models.Visualization.__tablename__: "visualization",
}

READ_WINDOW = datetime.timedelta(days=30)


def read_boundary(created_at):
    return created_at.replace(microsecond=0)


def public_read_filters(event_object_type, boundaries):
    return [
        models.Event.org_id == current_org.id,
        models.Event.action == "view",
        models.Event.object_type == event_object_type,
        models.Event.additional_properties["public"].astext == "true",
        models.Event.additional_properties[models.CLIENT_SUBMITTED_KEY].astext == "false",
        models.Event.additional_properties["outcome"].astext == "ok",
        or_(
            *[
                and_(models.Event.object_id == str(object_id), models.Event.created_at >= minted_at)
                for object_id, minted_at in boundaries.items()
            ]
        ),
    ]


def public_reads(event_object_type, boundaries):
    if not boundaries:
        return {}

    since = utcnow() - READ_WINDOW
    rows = (
        models.db.session.query(
            models.Event.object_id,
            func.max(models.Event.created_at),
            func.count().filter(models.Event.created_at >= since),
        )
        .filter(*public_read_filters(event_object_type, boundaries))
        .group_by(models.Event.object_id)
        .all()
    )

    return {int(object_id): (last_read, reads) for object_id, last_read, reads in rows}


def dashboard_targets(org, object_ids):
    if not object_ids:
        return {}

    rows = models.Dashboard.query.filter(
        models.Dashboard.id.in_(object_ids),
        models.Dashboard.org_id == org.id,
    ).all()
    return {dashboard.id: dashboard for dashboard in rows}


def visualization_targets(org, object_ids):
    if not object_ids:
        return {}

    rows = (
        models.db.session.query(models.Visualization, models.Query)
        .join(models.Query, models.Visualization.query_id == models.Query.id)
        .filter(
            models.Visualization.id.in_(object_ids),
            models.Query.org_id == org.id,
        )
        .all()
    )
    return {visualization.id: (visualization, query) for visualization, query in rows}


def serialize_key(key, name, query_id, target_archived, access):
    last_read, reads = access or (None, 0)

    return {
        "type": SHARE_TYPES[key.object_type],
        "object_id": key.object_id,
        "name": name,
        "query_id": query_id,
        "token": key.api_key,
        "created_at": key.created_at,
        "expires_at": key.expires_at,
        "created_by": ({"id": key.created_by.id, "name": key.created_by.name} if key.created_by else None),
        "target_missing": name is None,
        "target_archived": target_archived,
        "last_accessed_at": last_read,
        "reads_last_30_days": reads,
    }


def visualization_label(visualization, query):
    if query is None:
        return None

    if not visualization.name:
        return query.name

    return "{}: {}".format(query.name, visualization.name)


@routes.route(org_scoped_rule("/api/admin/shared_links"), methods=["GET"])
@login_required
@require_admin
def shared_links(org_slug=None):
    keys = models.ApiKey.query.filter(
        models.ApiKey.org_id == current_org.id,
        models.ApiKey.active.is_(True),
        models.ApiKey.object_type.in_(SHARE_TYPES),
    ).all()

    minted_at = {object_type: {} for object_type in SHARE_TYPES}
    for key in keys:
        minted_at[key.object_type][key.object_id] = read_boundary(key.created_at)

    dashboards = dashboard_targets(current_org, list(minted_at[models.Dashboard.__tablename__]))
    visualizations = visualization_targets(
        current_org, list(minted_at[models.Visualization.__tablename__])
    )
    reads = {
        object_type: public_reads(SHARE_TYPES[object_type], boundaries)
        for object_type, boundaries in minted_at.items()
    }

    rows = []
    for key in keys:
        access = reads[key.object_type].get(key.object_id)

        if key.object_type == models.Dashboard.__tablename__:
            dashboard = dashboards.get(key.object_id)
            rows.append(
                serialize_key(
                    key,
                    dashboard.name if dashboard else None,
                    None,
                    bool(dashboard and dashboard.is_archived),
                    access,
                )
            )
            continue

        target = visualizations.get(key.object_id)
        visualization, query = target if target else (None, None)
        rows.append(
            serialize_key(
                key,
                visualization_label(visualization, query),
                query.id if query else None,
                bool(query and query.is_archived),
                access,
            )
        )

    rows.sort(key=lambda row: row["created_at"], reverse=True)

    record_event(
        current_org,
        current_user._get_current_object(),
        {"action": "list", "object_type": "shared_links"},
    )

    return json_response(
        {
            "shared_links": rows,
            "public_urls_disabled": bool(current_org.get_setting("disable_public_urls")),
        }
    )
