from __future__ import annotations

from datetime import datetime, timezone


def _result_payload(spec):
    columns = [{"name": name, "type": kind, "friendly_name": name} for name, kind in spec["columns"]]
    names = [name for name, _ in spec["columns"]]
    return {
        "columns": columns,
        "rows": [dict(zip(names, row)) for row in spec.get("rows", [])],
    }


def create_sources(models, org, fixture, query_runners, ConfigurationContainer, log):
    sources = {}
    for spec in fixture["data_sources"]:
        existing = models.DataSource.query.filter(
            models.DataSource.org == org, models.DataSource.name == spec["name"]
        ).first()
        if existing is not None:
            sources[spec["key"]] = existing
            log(f"data source {spec['name']} already exists")
            continue

        runner = query_runners.get(spec["type"])
        if runner is None:
            raise RuntimeError(f"no query runner registered for type {spec['type']!r}")
        options = ConfigurationContainer(spec["options"], runner.configuration_schema())
        if not options.is_valid():
            raise RuntimeError(f"invalid options for data source {spec['name']!r}")
        sources[spec["key"]] = models.DataSource.create_with_group(
            name=spec["name"], type=spec["type"], options=options, org=org
        )
        log(f"data source {spec['name']} ({spec['type']})")
    models.db.session.flush()
    return sources


def create_queries(models, org, admin, fixture, sources, gen_query_hash, log):
    queries = {}
    visualizations = {}
    for spec in fixture["queries"]:
        source = sources[spec["source"]]
        existing = models.Query.query.filter(
            models.Query.org == org, models.Query.name == spec["name"]
        ).first()
        if existing is not None:
            queries[spec["key"]] = existing
            for vis in existing.visualizations:
                visualizations[(spec["key"], vis.name)] = vis
            log(f"query {spec['name']} already exists")
            continue

        query = models.Query.create(
            name=spec["name"],
            description=spec.get("description", ""),
            query_text=spec["query"],
            query_hash=gen_query_hash(spec["query"]),
            data_source=source,
            org=org,
            user=admin,
            is_draft=False,
            is_archived=False,
            schedule=None,
            options={},
            tags=spec.get("tags", []),
        )
        models.db.session.add(query)
        models.db.session.flush()

        result = models.QueryResult(
            org=org,
            data_source=source,
            query_hash=query.query_hash,
            query_text=query.query_text,
            data=_result_payload(spec),
            runtime=0.0,
            retrieved_at=datetime.now(timezone.utc),
        )
        models.db.session.add(result)
        models.db.session.flush()
        query.latest_query_data = result

        queries[spec["key"]] = query
        by_name = {vis.name: vis for vis in query.visualizations}
        for vis_spec in spec.get("visualizations", []):
            existing = by_name.get(vis_spec["name"])
            if existing is None:
                existing = models.Visualization(
                    query_rel=query,
                    name=vis_spec["name"],
                    type=vis_spec["type"],
                    description="",
                    options=vis_spec.get("options", {}),
                )
                models.db.session.add(existing)
                models.db.session.flush()
            visualizations[(spec["key"], vis_spec["name"])] = existing
        log(f"query {spec['name']} ({len(spec.get('rows', []))} stored rows)")
    models.db.session.flush()
    return queries, visualizations


def create_dashboards(models, org, admin, fixture, visualizations, log):
    for spec in fixture["dashboards"]:
        if models.Dashboard.query.filter(
            models.Dashboard.org == org, models.Dashboard.slug == spec["slug"]
        ).first():
            log(f"dashboard {spec['name']} already exists")
            continue

        dashboard = models.Dashboard(
            name=spec["name"],
            slug=spec["slug"],
            org=org,
            user=admin,
            is_draft=False,
            is_archived=False,
            layout=[],
            tags=spec.get("tags", []),
        )
        models.db.session.add(dashboard)
        models.db.session.flush()
        for widget_spec in spec["widgets"]:
            models.db.session.add(
                models.Widget(
                    dashboard=dashboard,
                    visualization=visualizations[(widget_spec["query"], widget_spec["visualization"])],
                    text="",
                    width=1,
                    options={
                        "position": widget_spec["position"],
                        "isHidden": False,
                        "parameterMappings": {},
                    },
                )
            )
        log(f"dashboard {spec['name']}")
    models.db.session.commit()


def find_queries(models, org, fixture):
    queries = {}
    for spec in fixture["queries"]:
        query = models.Query.query.filter(
            models.Query.org == org, models.Query.name == spec["name"]
        ).first()
        if query is None:
            raise RuntimeError(
                f"query {spec['name']!r} is missing from a stack that was already seeded. "
                "The fixture and this instance have diverged; `down -v` and seed again."
            )
        queries[spec["key"]] = query
    return queries
