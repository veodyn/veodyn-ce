from collections.abc import Sequence

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.rename_table("feed_expectation", "capture_expectation")
    op.execute("ALTER TABLE capture_expectation RENAME CONSTRAINT feed_expectation_pkey TO capture_expectation_pkey")
    op.execute(
        "ALTER TABLE capture_expectation RENAME CONSTRAINT ck_feed_expectation_positive "
        "TO ck_capture_expectation_positive"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE capture_expectation RENAME CONSTRAINT capture_expectation_pkey TO feed_expectation_pkey")
    op.execute(
        "ALTER TABLE capture_expectation RENAME CONSTRAINT ck_capture_expectation_positive "
        "TO ck_feed_expectation_positive"
    )
    op.rename_table("capture_expectation", "feed_expectation")
