import sqlparse
from flask import jsonify, request, url_for
from flask_login import login_required
from flask_restful import abort
from funcy import partial, project
from sqlalchemy.orm.exc import NoResultFound, StaleDataError
from sqlparse.exceptions import SQLParseError

from redash import models, settings
from redash.authentication.org_resolving import current_org
from redash.handlers.base import (
    BaseResource,
    filter_by_tags,
    get_object_or_404,
    org_scoped_rule,
    paginate,
    routes,
)
from redash.handlers.base import order_results as _order_results
from redash.handlers.idempotency import (
    commit_or_winner,
    pop_key,
    record,
    refuse_different_request,
    replay_or_none,
)
from redash.handlers.preconditions import check_unchanged, pop_expected
from redash.handlers.query_results import run_query
from redash.models.parameterized_query import ParameterizedQuery
from redash.permissions import (
    can_modify,
    is_admin_or_owner,
    not_view_only,
    require_access,
    require_admin_or_owner,
    require_object_modify_permission,
    require_permission,
    view_only,
)
from redash.serializers import QuerySerializer
from redash.utils import collect_parameters_from_request

order_map = {
    "name": "lowercase_name",
    "-name": "-lowercase_name",
    "created_at": "created_at",
    "-created_at": "-created_at",
    "updated_at": "updated_at",
    "-updated_at": "-updated_at",
    "schedule": "interval",
    "-schedule": "-interval",
    "runtime": "query_results-runtime",
    "-runtime": "-query_results-runtime",
    "executed_at": "query_results-retrieved_at",
    "-executed_at": "-query_results-retrieved_at",
    "created_by": "users-name",
    "-created_by": "-users-name",
    "starred_at": "favorites-created_at",
    "-starred_at": "-favorites-created_at",
}

order_results = partial(_order_results, default_order="-created_at", allowed_orders=order_map)


@routes.route(org_scoped_rule("/api/queries/format"), methods=["POST"])
@login_required
def format_sql_query(org_slug=None):
    arguments = request.get_json(force=True)
    query = arguments.get("query", "")

    try:
        formatted = sqlparse.format(query, **settings.SQLPARSE_FORMAT_OPTIONS)
    except SQLParseError:
        abort(400, message="Query is too large or too deeply nested to format.")

    return jsonify({"query": formatted})


class QuerySearchResource(BaseResource):
    @require_permission("view_query")
    def get(self):
        term = request.args.get("q", "")
        if not term:
            return []

        include_drafts = request.args.get("include_drafts") is not None

        self.record_event({"action": "search", "object_type": "query", "term": term})

        new_location = url_for(
            "queries",
            q=term,
            org_slug=current_org.slug,
            drafts="true" if include_drafts else "false",
        )
        return {}, 301, {"Location": new_location}


class QueryRecentResource(BaseResource):
    @require_permission("view_query")
    def get(self):
        results = models.Query.by_user(self.current_user).order_by(models.Query.updated_at.desc()).limit(10)
        return QuerySerializer(results, with_last_modified_by=False, with_user=False).serialize()


class BaseQueryListResource(BaseResource):
    def get_queries(self, search_term):
        if search_term:
            results = models.Query.search(
                search_term,
                self.current_user.group_ids,
                self.current_user.id,
                include_drafts=False,
                multi_byte_search=current_org.get_setting("multi_byte_search_enabled"),
            )
        else:
            results = models.Query.all_queries(self.current_user.group_ids, self.current_user.id, include_drafts=False)
        return filter_by_tags(results, models.Query.tags)

    @require_permission("view_query")
    def get(self):
        search_term = request.args.get("q", "")

        queries = self.get_queries(search_term)

        results = filter_by_tags(queries, models.Query.tags)

        ordered_results = order_results(results, fallback=not bool(search_term))

        page = request.args.get("page", 1, type=int)
        page_size = request.args.get("page_size", 25, type=int)

        response = paginate(
            ordered_results,
            page=page,
            page_size=page_size,
            serializer=QuerySerializer,
            with_stats=True,
            with_last_modified_by=False,
        )

        if search_term:
            self.record_event({"action": "search", "object_type": "query", "term": search_term})
        else:
            self.record_event({"action": "list", "object_type": "query"})

        return response


CREATABLE_QUERY_FIELDS = ("name", "description", "query", "options", "schedule", "tags")
EDITABLE_QUERY_FIELDS = CREATABLE_QUERY_FIELDS + ("data_source_id", "is_draft", "is_archived", "version")


def require_access_to_dropdown_queries(user, query_def):
    parameters = query_def.get("options", {}).get("parameters", [])
    dropdown_query_ids = set([str(p["queryId"]) for p in parameters if p["type"] == "query"])

    for dropdown_query_id in dropdown_query_ids:
        try:
            dropdown_query = models.Query.get_by_id_and_org(dropdown_query_id, current_org)
        except NoResultFound:
            dropdown_query = None

        if dropdown_query is None or dropdown_query.data_source is None:
            abort(
                400,
                message="You are trying to associate a dropdown query that does not have a matching group. "
                "Please verify the dropdown query id you are trying to associate with this query.",
            )

        require_access(dropdown_query.data_source, user, view_only)


class QueryListResource(BaseQueryListResource):
    @require_permission("create_query")
    def post(self):
        query_def = request.get_json(force=True)
        key = pop_key(query_def)
        data_source = models.DataSource.get_by_id_and_org(query_def.pop("data_source_id"), self.current_org)
        require_access(data_source, self.current_user, not_view_only)
        require_access_to_dropdown_queries(self.current_user, query_def)

        def check(recorded):
            if recorded.data_source_id != data_source.id:
                refuse_different_request()
            require_access(recorded.data_source, self.current_user, not_view_only)

        existing = replay_or_none(self.current_org, self.current_user, key, models.Query, check)
        if existing is not None:
            return self._serialize_created(existing)

        query_def = project(query_def, CREATABLE_QUERY_FIELDS)
        query_def["query_text"] = query_def.pop("query")
        query_def["user"] = self.current_user
        query_def["data_source"] = data_source
        query_def["org"] = self.current_org
        query_def["is_draft"] = True
        query = models.Query.create(**query_def)
        models.db.session.add(query)
        models.db.session.flush()
        query.update_latest_result_by_query_hash()
        record(self.current_org, self.current_user, key, models.Query.__tablename__, query)
        winner = commit_or_winner(self.current_org, self.current_user, key, models.Query, check)
        if winner is not None:
            return self._serialize_created(winner)

        self.record_event({"action": "create", "object_id": query.id, "object_type": "query"})

        return self._serialize_created(query)

    def _serialize_created(self, query):
        return QuerySerializer(
            query, with_visualizations=True, with_api_key=is_admin_or_owner(query.user_id)
        ).serialize()


class QueryArchiveResource(BaseQueryListResource):
    def get_queries(self, search_term):
        if search_term:
            return models.Query.search(
                search_term,
                self.current_user.group_ids,
                self.current_user.id,
                include_drafts=False,
                include_archived=True,
                multi_byte_search=current_org.get_setting("multi_byte_search_enabled"),
            )
        else:
            return models.Query.all_queries(
                self.current_user.group_ids,
                self.current_user.id,
                include_drafts=False,
                include_archived=True,
            )


class MyQueriesResource(BaseResource):
    @require_permission("view_query")
    def get(self):
        search_term = request.args.get("q", "")
        if search_term:
            results = models.Query.search_by_user(
                search_term,
                self.current_user,
                multi_byte_search=current_org.get_setting("multi_byte_search_enabled"),
            )
        else:
            results = models.Query.by_user(self.current_user)

        results = filter_by_tags(results, models.Query.tags)

        ordered_results = order_results(results, fallback=not bool(search_term))

        page = request.args.get("page", 1, type=int)
        page_size = request.args.get("page_size", 25, type=int)
        return paginate(
            ordered_results,
            page,
            page_size,
            QuerySerializer,
            with_stats=True,
            with_last_modified_by=False,
        )


class QueryResource(BaseResource):
    @require_permission("edit_query")
    def post(self, query_id):
        query = get_object_or_404(models.Query.get_by_id_and_org, query_id, self.current_org)
        query_def = request.get_json(force=True)

        require_object_modify_permission(query, self.current_user)
        check_unchanged(models.Query, query.id, pop_expected(query_def))
        require_access_to_dropdown_queries(self.current_user, query_def)

        query_def = project(query_def, EDITABLE_QUERY_FIELDS)
        if "is_archived" in query_def and not isinstance(query_def["is_archived"], bool):
            abort(400, message="is_archived must be true or false.")
        if query_def.get("is_archived") is True and not query.is_archived:
            require_admin_or_owner(query.user_id)

        if "query" in query_def:
            query_def["query_text"] = query_def.pop("query")

        if "tags" in query_def:
            query_def["tags"] = [tag for tag in query_def["tags"] if tag]

        if "data_source_id" in query_def:
            data_source = models.DataSource.get_by_id_and_org(query_def["data_source_id"], self.current_org)
            require_access(data_source, self.current_user, not_view_only)

        query_def["last_modified_by"] = self.current_user
        query_def["changed_by"] = self.current_user
        if "version" in query_def and query_def["version"] != query.version:
            abort(409)

        try:
            self.update_model(query, query_def)
            models.db.session.commit()
            query.update_latest_result_by_query_hash()
            models.db.session.commit()
        except StaleDataError:
            abort(409)

        return QuerySerializer(
            query, with_visualizations=True, with_api_key=is_admin_or_owner(query.user_id)
        ).serialize()

    @require_permission("view_query")
    def get(self, query_id):
        q = get_object_or_404(models.Query.get_by_id_and_org, query_id, self.current_org)
        require_access(q, self.current_user, view_only)

        result = QuerySerializer(q, with_visualizations=True, with_api_key=is_admin_or_owner(q.user_id)).serialize()
        result["can_edit"] = can_modify(q, self.current_user)

        if is_admin_or_owner(q.user_id):
            tokens = {vis.id: models.ApiKey.get_by_object(vis) for vis in q.visualizations}
            for serialized in result["visualizations"]:
                api_key = tokens.get(serialized["id"])
                if api_key:
                    serialized["api_key"] = api_key.api_key

        self.record_event({"action": "view", "object_id": query_id, "object_type": "query"})

        return result

    def delete(self, query_id):
        query = get_object_or_404(models.Query.get_by_id_and_org, query_id, self.current_org)
        require_admin_or_owner(query.user_id)
        check_unchanged(models.Query, query.id, request.args.get("expected_updated_at"))
        query.archive(self.current_user)
        models.db.session.commit()


class QueryRegenerateApiKeyResource(BaseResource):
    @require_permission("edit_query")
    def post(self, query_id):
        query = get_object_or_404(models.Query.get_by_id_and_org, query_id, self.current_org)
        require_admin_or_owner(query.user_id)
        query.regenerate_api_key()
        models.db.session.commit()

        self.record_event(
            {
                "action": "regnerate_api_key",
                "object_id": query_id,
                "object_type": "query",
            }
        )

        result = QuerySerializer(query, with_api_key=True).serialize()
        return result


class QueryForkResource(BaseResource):
    @require_permission("edit_query")
    def post(self, query_id):
        key = pop_key(request.get_json(force=True, silent=True) or {})
        query = get_object_or_404(models.Query.get_by_id_and_org, query_id, self.current_org)
        require_access(query.data_source, self.current_user, not_view_only)

        def check(recorded):
            if recorded.data_source_id != query.data_source_id or not recorded.name.startswith(
                "Copy of (#{}) ".format(query.id)
            ):
                refuse_different_request()
            require_access(recorded.data_source, self.current_user, not_view_only)

        existing = replay_or_none(self.current_org, self.current_user, key, models.Query, check)
        if existing is not None:
            return self._serialize_fork(existing)

        forked_query = query.fork(self.current_user)
        record(self.current_org, self.current_user, key, models.Query.__tablename__, forked_query)
        winner = commit_or_winner(self.current_org, self.current_user, key, models.Query, check)
        if winner is not None:
            return self._serialize_fork(winner)

        self.record_event({"action": "fork", "object_id": query_id, "object_type": "query"})

        return self._serialize_fork(forked_query)

    def _serialize_fork(self, forked_query):
        return QuerySerializer(
            forked_query, with_visualizations=True, with_api_key=is_admin_or_owner(forked_query.user_id)
        ).serialize()


class QueryRefreshResource(BaseResource):
    def post(self, query_id):
        if self.current_user.is_api_user():
            abort(403, message="Please use a user API key.")

        query = get_object_or_404(models.Query.get_by_id_and_org, query_id, self.current_org)
        require_access(query, self.current_user, not_view_only)

        parameter_values = collect_parameters_from_request(request.args)
        parameterized_query = ParameterizedQuery(query.query_text, org=self.current_org)
        should_apply_auto_limit = query.options.get("apply_auto_limit", False)
        return run_query(parameterized_query, parameter_values, query.data_source, query.id, should_apply_auto_limit)


class QueryTagsResource(BaseResource):
    def get(self):
        tags = models.Query.all_tags(self.current_user, include_drafts=False)
        return {"tags": [{"name": name, "count": count} for name, count in tags]}


class QueryFavoriteListResource(BaseResource):
    def get(self):
        search_term = request.args.get("q")

        if search_term:
            base_query = models.Query.search(
                search_term,
                self.current_user.group_ids,
                include_drafts=True,
                limit=None,
                multi_byte_search=current_org.get_setting("multi_byte_search_enabled"),
            )
            favorites = models.Query.favorites(self.current_user, base_query=base_query)
        else:
            favorites = models.Query.favorites(self.current_user)

        favorites = filter_by_tags(favorites, models.Query.tags)

        ordered_favorites = order_results(favorites, fallback=not bool(search_term))

        page = request.args.get("page", 1, type=int)
        page_size = request.args.get("page_size", 25, type=int)
        response = paginate(
            ordered_favorites,
            page,
            page_size,
            QuerySerializer,
            with_stats=True,
            with_last_modified_by=False,
        )

        self.record_event(
            {
                "action": "load_favorites",
                "object_type": "query",
                "params": {
                    "q": search_term,
                    "tags": request.args.getlist("tags"),
                    "page": page,
                },
            }
        )

        return response
