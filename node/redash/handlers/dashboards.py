from flask import request, url_for
from flask_restful import abort
from funcy import partial, project
from sqlalchemy.orm.exc import StaleDataError

from redash import models, settings
from redash.handlers.base import (
    BaseResource,
    filter_by_tags,
    get_object_or_404,
    paginate,
    parse_expires_at,
    record_public_read,
)
from redash.handlers.base import order_results as _order_results
from redash.handlers.idempotency import (
    commit_or_winner,
    pop_key,
    record,
    replay_or_none,
)
from redash.handlers.preconditions import check_unchanged, pop_expected
from redash.permissions import (
    can_modify,
    require_admin_or_owner,
    require_any_of_permission,
    require_object_modify_permission,
    require_permission,
)
from redash.security import csp_allows_embeding
from redash.serializers import DashboardSerializer, public_dashboard

order_map = {
    "name": "lowercase_name",
    "-name": "-lowercase_name",
    "created_at": "created_at",
    "-created_at": "-created_at",
    "starred_at": "favorites-created_at",
    "-starred_at": "-favorites-created_at",
}

order_results = partial(_order_results, default_order="-created_at", allowed_orders=order_map)


def public_dashboard_url(token, org_slug=None):
    if settings.MULTI_ORG:
        index_url = url_for("redash.index", org_slug=org_slug, _external=True)
    else:
        index_url = url_for("redash.index", _external=True)

    return "{}public/dashboards/{}".format(index_url, token)


class BaseDashboardListResource(BaseResource):
    def get_dashboards(self, search_term):
        if search_term:
            return models.Dashboard.search(
                self.current_org,
                self.current_user.group_ids,
                self.current_user.id,
                search_term,
            )
        else:
            return models.Dashboard.all(self.current_org, self.current_user.group_ids, self.current_user.id)

    @require_permission("list_dashboards")
    def get(self):
        search_term = request.args.get("q")

        results = self.get_dashboards(search_term)

        results = filter_by_tags(results, models.Dashboard.tags)

        ordered_results = order_results(results, fallback=not bool(search_term))

        page = request.args.get("page", 1, type=int)
        page_size = request.args.get("page_size", 25, type=int)

        response = paginate(
            ordered_results,
            page=page,
            page_size=page_size,
            serializer=DashboardSerializer,
        )

        if search_term:
            self.record_event({"action": "search", "object_type": "dashboard", "term": search_term})
        else:
            self.record_event({"action": "list", "object_type": "dashboard"})

        return response


class DashboardListResource(BaseDashboardListResource):
    @require_permission("create_dashboard")
    def post(self):
        dashboard_properties = request.get_json(force=True)
        key = pop_key(dashboard_properties)

        def check(recorded):
            require_object_modify_permission(recorded, self.current_user)

        existing = replay_or_none(self.current_org, self.current_user, key, models.Dashboard, check)
        if existing is not None:
            return DashboardSerializer(existing).serialize()

        dashboard = models.Dashboard(
            name=dashboard_properties["name"],
            org=self.current_org,
            user=self.current_user,
            is_draft=True,
            layout=[],
        )
        models.db.session.add(dashboard)
        record(self.current_org, self.current_user, key, models.Dashboard.__tablename__, dashboard)
        winner = commit_or_winner(self.current_org, self.current_user, key, models.Dashboard, check)
        if winner is not None:
            return DashboardSerializer(winner).serialize()
        return DashboardSerializer(dashboard).serialize()


class DashboardArchiveResource(BaseDashboardListResource):
    def get_dashboards(self, search_term):
        if search_term:
            return models.Dashboard.search(
                self.current_org,
                self.current_user.group_ids,
                self.current_user.id,
                search_term,
                include_archived=True,
            )
        else:
            return models.Dashboard.all(
                self.current_org,
                self.current_user.group_ids,
                self.current_user.id,
                include_archived=True,
            )


class MyDashboardsResource(BaseResource):
    @require_permission("list_dashboards")
    def get(self):
        search_term = request.args.get("q", "")
        if search_term:
            results = models.Dashboard.search_by_user(search_term, self.current_user)
        else:
            results = models.Dashboard.by_user(self.current_user)

        results = filter_by_tags(results, models.Dashboard.tags)

        ordered_results = order_results(results, fallback=not bool(search_term))

        page = request.args.get("page", 1, type=int)
        page_size = request.args.get("page_size", 25, type=int)
        return paginate(ordered_results, page, page_size, DashboardSerializer)


class DashboardResource(BaseResource):
    @require_permission("list_dashboards")
    def get(self, dashboard_id=None):
        if request.args.get("legacy") is not None:
            fn = models.Dashboard.get_by_slug_and_org
        else:
            fn = models.Dashboard.get_by_id_and_org

        dashboard = get_object_or_404(fn, dashboard_id, self.current_org)
        response = DashboardSerializer(dashboard, with_widgets=True, user=self.current_user).serialize()

        api_key = models.ApiKey.get_by_object(dashboard)
        if api_key:
            response["public_url"] = public_dashboard_url(api_key.api_key, org_slug=self.current_org.slug)
            response["api_key"] = api_key.api_key

        response["can_edit"] = can_modify(dashboard, self.current_user)

        self.record_event({"action": "view", "object_id": dashboard.id, "object_type": "dashboard"})

        return response

    @require_permission("edit_dashboard")
    def post(self, dashboard_id):
        dashboard_properties = request.get_json(force=True)
        if "is_archived" in dashboard_properties and not isinstance(dashboard_properties["is_archived"], bool):
            abort(400, message="is_archived must be true or false.")
        dashboard = models.Dashboard.get_by_id_and_org(dashboard_id, self.current_org)

        require_object_modify_permission(dashboard, self.current_user)
        expected = pop_expected(dashboard_properties)

        updates = project(
            dashboard_properties,
            (
                "name",
                "layout",
                "version",
                "tags",
                "is_draft",
                "is_archived",
                "dashboard_filters_enabled",
                "options",
            ),
        )

        if updates.get("is_archived") is True and not dashboard.is_archived:
            require_admin_or_owner(dashboard.user_id)
        check_unchanged(models.Dashboard, dashboard.id, expected)

        if "version" in updates and updates["version"] != dashboard.version:
            abort(409)

        updates["changed_by"] = self.current_user

        self.update_model(dashboard, updates)
        models.db.session.add(dashboard)
        try:
            models.db.session.commit()
        except StaleDataError:
            abort(409)

        result = DashboardSerializer(dashboard, with_widgets=True, user=self.current_user).serialize()

        self.record_event({"action": "edit", "object_id": dashboard.id, "object_type": "dashboard"})

        return result

    @require_permission("edit_dashboard")
    def delete(self, dashboard_id):
        dashboard = models.Dashboard.get_by_id_and_org(dashboard_id, self.current_org)
        require_admin_or_owner(dashboard.user_id)
        check_unchanged(models.Dashboard, dashboard.id, request.args.get("expected_updated_at"))
        dashboard.is_archived = True
        try:
            dashboard.record_changes(changed_by=self.current_user)
        except StaleDataError:
            abort(409)
        models.db.session.add(dashboard)
        try:
            d = DashboardSerializer(dashboard, with_widgets=True, user=self.current_user).serialize()
            models.db.session.commit()
        except StaleDataError:
            abort(409)

        self.record_event({"action": "archive", "object_id": dashboard.id, "object_type": "dashboard"})

        return d


class PublicDashboardResource(BaseResource):
    decorators = [csp_allows_embeding]

    def get(self, token):
        api_key, dashboard, outcome = models.ApiKey.resolve_share_token(token, models.Dashboard, self.current_org)

        if outcome == "ok" and self.current_org.get_setting("disable_public_urls"):
            outcome = "disabled"

        record_public_read(
            api_key.org if api_key else self.current_org,
            self.current_user,
            "dashboard",
            dashboard.id if dashboard else None,
            outcome,
            token,
        )

        if outcome != "ok":
            abort(404)

        return public_dashboard(dashboard)


class DashboardShareResource(BaseResource):
    @require_any_of_permission(("admin", "publish_dashboard"))
    def post(self, dashboard_id):
        dashboard = models.Dashboard.get_by_id_and_org(dashboard_id, self.current_org)
        require_admin_or_owner(dashboard.user_id)

        if self.current_org.get_setting("disable_public_urls"):
            abort(400, message="Public URLs are disabled.")

        expires_at = parse_expires_at(request.get_json(force=True, silent=True))

        try:
            api_key = models.ApiKey.get_or_create_for_object(dashboard, self.current_user)
        except models.ApiKey.TargetArchived:
            abort(404)

        api_key.expires_at = expires_at
        models.db.session.flush()
        models.db.session.commit()

        public_url = public_dashboard_url(api_key.api_key, org_slug=self.current_org.slug)

        self.record_event(
            {
                "action": "activate_api_key",
                "object_id": dashboard.id,
                "object_type": "dashboard",
            }
        )

        return {
            "public_url": public_url,
            "api_key": api_key.api_key,
            "expires_at": api_key.expires_at,
        }

    @require_any_of_permission(("admin", "publish_dashboard"))
    def delete(self, dashboard_id):
        dashboard = models.Dashboard.get_by_id_and_org(dashboard_id, self.current_org)
        require_admin_or_owner(dashboard.user_id)
        revoked = models.ApiKey.deactivate_for_object(dashboard)

        if revoked:
            models.db.session.commit()

        self.record_event(
            {
                "action": "deactivate_api_key",
                "object_id": dashboard.id,
                "object_type": "dashboard",
            }
        )


class DashboardTagsResource(BaseResource):
    @require_permission("list_dashboards")
    def get(self):
        tags = models.Dashboard.all_tags(self.current_org, self.current_user)
        return {"tags": [{"name": name, "count": count} for name, count in tags]}


class DashboardFavoriteListResource(BaseResource):
    def get(self):
        search_term = request.args.get("q")

        if search_term:
            base_query = models.Dashboard.search(
                self.current_org,
                self.current_user.group_ids,
                self.current_user.id,
                search_term,
            )
            favorites = models.Dashboard.favorites(self.current_user, base_query=base_query)
        else:
            favorites = models.Dashboard.favorites(self.current_user)

        favorites = filter_by_tags(favorites, models.Dashboard.tags)

        favorites = order_results(favorites, fallback=not bool(search_term))

        page = request.args.get("page", 1, type=int)
        page_size = request.args.get("page_size", 25, type=int)
        response = paginate(favorites, page, page_size, DashboardSerializer)

        self.record_event(
            {
                "action": "load_favorites",
                "object_type": "dashboard",
                "params": {
                    "q": search_term,
                    "tags": request.args.getlist("tags"),
                    "page": page,
                },
            }
        )

        return response


class DashboardForkResource(BaseResource):
    @require_permission("edit_dashboard")
    def post(self, dashboard_id):
        dashboard = models.Dashboard.get_by_id_and_org(dashboard_id, self.current_org)

        fork_dashboard = dashboard.fork(self.current_user)
        models.db.session.commit()

        self.record_event({"action": "fork", "object_id": dashboard_id, "object_type": "dashboard"})

        return DashboardSerializer(fork_dashboard, with_widgets=True).serialize()
