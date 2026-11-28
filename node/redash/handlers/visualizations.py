from flask import request
from flask_restful import abort

from redash import models, public_execution
from redash.handlers.base import (
    BaseResource,
    get_object_or_404,
    parse_expires_at,
    record_public_read,
)
from redash.handlers.idempotency import (
    commit_or_winner,
    pop_key,
    record,
    refuse_different_request,
    replay_or_none,
)
from redash.handlers.preconditions import check_unchanged, pop_expected
from redash.permissions import (
    require_admin_or_owner,
    require_any_of_permission,
    require_object_modify_permission,
    require_permission,
)
from redash.security import csp_allows_embeding
from redash.serializers import public_visualization, serialize_visualization


class VisualizationListResource(BaseResource):
    @require_permission("edit_query")
    def post(self):
        kwargs = request.get_json(force=True)
        key = pop_key(kwargs)

        query = get_object_or_404(models.Query.get_by_id_and_org, kwargs.pop("query_id"), self.current_org)
        require_object_modify_permission(query, self.current_user)

        def check(recorded):
            if recorded.query_id != query.id:
                refuse_different_request()
            require_object_modify_permission(recorded.query_rel, self.current_user)

        existing = replay_or_none(self.current_org, self.current_user, key, models.Visualization, check)
        if existing is not None:
            return serialize_visualization(existing, with_query=False)

        kwargs["query_rel"] = query

        vis = models.Visualization(**kwargs)
        models.db.session.add(vis)
        record(self.current_org, self.current_user, key, models.Visualization.__tablename__, vis)
        winner = commit_or_winner(self.current_org, self.current_user, key, models.Visualization, check)
        if winner is not None:
            return serialize_visualization(winner, with_query=False)
        return serialize_visualization(vis, with_query=False)


class VisualizationResource(BaseResource):
    @require_permission("edit_query")
    def post(self, visualization_id):
        vis = get_object_or_404(models.Visualization.get_by_id_and_org, visualization_id, self.current_org)
        require_object_modify_permission(vis.query_rel, self.current_user)

        kwargs = request.get_json(force=True)
        check_unchanged(models.Visualization, vis.id, pop_expected(kwargs))

        kwargs.pop("id", None)
        kwargs.pop("query_id", None)

        self.update_model(vis, kwargs)
        models.db.session.commit()
        return serialize_visualization(vis, with_query=False)

    @require_permission("edit_query")
    def delete(self, visualization_id):
        vis = get_object_or_404(models.Visualization.get_by_id_and_org, visualization_id, self.current_org)
        require_object_modify_permission(vis.query_rel, self.current_user)
        check_unchanged(models.Visualization, vis.id, request.args.get("expected_updated_at"))
        self.record_event(
            {
                "action": "delete",
                "object_id": visualization_id,
                "object_type": "Visualization",
            }
        )
        models.ApiKey.deactivate_for_object(vis)
        models.db.session.delete(vis)
        models.db.session.commit()


class VisualizationShareResource(BaseResource):
    @require_any_of_permission(("admin", "publish_visualization"))
    def post(self, visualization_id):
        vis = get_object_or_404(models.Visualization.get_by_id_and_org, visualization_id, self.current_org)
        require_admin_or_owner(vis.query_rel.user_id)

        if self.current_org.get_setting("disable_public_urls"):
            abort(400, message="Public URLs are disabled.")

        expires_at = parse_expires_at(request.get_json(force=True, silent=True))

        try:
            api_key = models.ApiKey.get_or_create_for_object(vis, self.current_user)
        except models.ApiKey.TargetArchived:
            abort(404)

        api_key.expires_at = expires_at
        models.db.session.flush()
        models.db.session.commit()

        self.record_event(
            {
                "action": "activate_api_key",
                "object_id": vis.id,
                "object_type": "visualization",
            }
        )

        return {"api_key": api_key.api_key, "expires_at": api_key.expires_at}

    @require_any_of_permission(("admin", "publish_visualization"))
    def delete(self, visualization_id):
        vis = get_object_or_404(models.Visualization.get_by_id_and_org, visualization_id, self.current_org)
        require_admin_or_owner(vis.query_rel.user_id)
        revoked = models.ApiKey.deactivate_for_object(vis)

        if revoked:
            models.db.session.commit()

        self.record_event(
            {
                "action": "deactivate_api_key",
                "object_id": vis.id,
                "object_type": "visualization",
            }
        )


class PublicVisualizationResource(BaseResource):
    decorators = [csp_allows_embeding]

    def get(self, token):
        api_key, vis, outcome = models.ApiKey.resolve_share_token(token, models.Visualization, self.current_org)

        if outcome == "ok" and self.current_org.get_setting("disable_public_urls"):
            outcome = "disabled"

        record_public_read(
            api_key.org if api_key else self.current_org,
            self.current_user,
            "visualization",
            vis.id if vis else None,
            outcome,
            token,
        )

        if outcome != "ok":
            abort(404)

        raw = public_execution.supplied_parameters(request.args)
        if raw is None:
            return public_visualization(vis)

        try:
            return public_execution.respond(vis, token, raw)
        except public_execution.Rejected:
            abort(404)
