from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("feed_expectation", sa.Column("alert_id", sa.Integer(), nullable=True))
    op.add_column("feed_expectation", sa.Column("alert_query_id", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("feed_expectation", "alert_query_id")
    op.drop_column("feed_expectation", "alert_id")
