from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.services.redash import RedashClient
from veodyn_api.settings import Settings


def require_a_readable_query(redash: RedashClient, settings: Settings, query_id: int) -> None:
    try:
        redash.get_query(query_id, api_key=settings.redash_service_api_key)
    except ApiError as unreadable:
        if unreadable.error_id is not ErrorId.KPI_SOURCE_UNRESOLVABLE:
            raise
        raise ApiError(
            ErrorId.PUBLISHED_FEED_QUERY_UNREADABLE,
            f"query {query_id} does not exist or this service cannot read it",
            status_code=422,
        ) from unreadable
