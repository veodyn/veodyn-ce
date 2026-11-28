from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEX_NAME = "uq_published_feed_public_slug"


def upgrade() -> None:
    op.create_index(
        INDEX_NAME,
        "published_feed",
        ["slug"],
        unique=True,
        postgresql_where=sa.text("visibility = 'public'"),
    )


def downgrade() -> None:
    op.drop_index(INDEX_NAME, table_name="published_feed")
