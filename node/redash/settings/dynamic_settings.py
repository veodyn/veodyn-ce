from collections import defaultdict


def query_time_limit(is_scheduled, user_id, org_id):
    from redash import settings

    if is_scheduled:
        return settings.SCHEDULED_QUERY_TIME_LIMIT
    else:
        return settings.ADHOC_QUERY_TIME_LIMIT


def periodic_jobs():
    pass


QueryResultPersistence = None


def ssh_tunnel_auth():
    return {
    }


def database_key_definitions(default):
    definitions = defaultdict(lambda: default)
    definitions.update(
        {
        }
    )

    return definitions


database_extensions = []
