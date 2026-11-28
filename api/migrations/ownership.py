from alembic.runtime.environment import NameFilterParentNames, NameFilterType
from sqlalchemy.sql.schema import SchemaItem

CE_TABLES = frozenset(
    {
        "favorite",
        "tag_assignment",
        "capture_expectation",
        "published_feed",
        "publish_attempt",
        "connector_configuration",
        "ai_chat_thread",
        "ai_chat_turn",
        "ai_chat_draft",
        "ai_chat_draft_version",
        "ai_chat_draft_promotion",
    }
)
"""Every table the community chain creates.

Hand maintained, and `tests/test_migration_allowlists.py` holds the ratchet that
keeps it equal to the set of tables the revisions in `versions/` create. Add a
revision creating a table and forget this set, and the filter proposes dropping
your own new table.

The pack restates this set, twice, because it cannot import this tree. Those
copies are held to this one by the pack's `tests/test_allowlists_agree.py`,
which is the only place both trees exist at once.
"""


def include_name(name: str | None, type_: NameFilterType, parent_names: NameFilterParentNames) -> bool:
    if type_ == "table":
        return name in CE_TABLES
    return True


def include_object(
    object_: SchemaItem,
    name: str | None,
    type_: NameFilterType,
    reflected: bool,
    compare_to: SchemaItem | None,
) -> bool:
    if type_ == "table":
        return name in CE_TABLES
    return True
