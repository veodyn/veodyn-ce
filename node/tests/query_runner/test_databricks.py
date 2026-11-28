from unittest import TestCase

from redash.query_runner import split_sql_statements


class TestSplitMultipleSQLStatements(TestCase):
    def _assertSplitSql(self, sql, expected_stmt):
        stmt = split_sql_statements(sql)
        self.assertListEqual([s.strip() for s in stmt], [s.strip() for s in expected_stmt])

    def test_splits_multiple_statements_by_semicolon(self):
        self._assertSplitSql(
            """
select 1 as "column", 'a;b;c' as "column ; 2"
from "table;";
select 2 as column, if(true, x, "y;z") from table2 as "alias ; 2";
select 3 -- comment with ; semicolon
from table3
            """,
            [
                """
select 1 as "column", 'a;b;c' as "column ; 2"
from "table;"
                """,
                """
select 2 as column, if(true, x, "y;z") from table2 as "alias ; 2"
                """,
                """
select 3 -- comment with ; semicolon
from table3
                """,
            ],
        )

    def test_keeps_original_syntax(self):
        self._assertSplitSql(
            """
selECT   #TesT#;
INSERT LoReM
    IPSUM %^&*()
            """,
            [
                """
selECT   #TesT#
                """,
                """
INSERT LoReM
    IPSUM %^&*()
                """,
            ],
        )

        self._assertSplitSql(
            """
set test_var = 'hello';
select ${test_var}, 123 from table;
select 'qwerty' from ${test_var};
select now()
            """,
            [
                "set test_var = 'hello'",
                "select ${test_var}, 123 from table",
                "select 'qwerty' from ${test_var}",
                "select now()",
            ],
        )

    def test_keeps_comments(self):
        self._assertSplitSql(
            """
-- comment 1
SELECT x -- comment 2
-- comment 3
; -- comment 4

-- comment 5
DELETE FROM table -- comment 6
            """,
            [
                """
-- comment 1
SELECT x -- comment 2
-- comment 3
                """,
                """
-- comment 5
DELETE FROM table
                """,
            ],
        )

    def test_skips_empty_statements(self):
        self._assertSplitSql(
            """
;
-- comment 1
;
SELECT * FROM table;
-- comment 2
;
            """,
            [
                """
SELECT * FROM table
                """
            ],
        )

        self._assertSplitSql(";; -- comment 1", [""])
