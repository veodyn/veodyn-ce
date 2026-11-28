import ast
from pathlib import Path

from migrations.ownership import CE_TABLES
from tests.migration_chains import CE_MIGRATIONS, EE_TABLES, calls_named


def upgrade_body(tree: ast.AST) -> ast.AST:
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef) and node.name == "upgrade":
            return node
    raise AssertionError("a revision file has no upgrade() to read")


def tables_created_by(directory: Path) -> frozenset[str]:
    created: set[str] = set()
    for path in sorted(directory.glob("[0-9]*.py")):
        body = upgrade_body(ast.parse(path.read_text()))
        for call in calls_named(body, "create_table"):
            first = call.args[0]
            assert isinstance(first, ast.Constant), f"{path.name} names a table it does not spell out"
            created.add(str(first.value))
        for call in calls_named(body, "rename_table"):
            old, new = call.args[0], call.args[1]
            assert isinstance(old, ast.Constant) and isinstance(new, ast.Constant), (
                f"{path.name} renames a table it does not spell out"
            )
            created.discard(str(old.value))
            created.add(str(new.value))
    return frozenset(created)


def test_the_allowlist_is_every_table_the_community_revisions_still_create() -> None:
    assert tables_created_by(CE_MIGRATIONS / "versions") - EE_TABLES == CE_TABLES


def test_the_two_allowlists_do_not_overlap() -> None:
    assert CE_TABLES & EE_TABLES == frozenset()


def test_both_configure_calls_take_both_filters_and_the_version_table() -> None:
    calls = calls_named(ast.parse((CE_MIGRATIONS / "env.py").read_text()), "configure")

    assert len(calls) == 2, f"expected an offline and an online configure call, found {len(calls)}"
    for call in calls:
        kwargs = {keyword.arg: keyword.value for keyword in call.keywords if keyword.arg is not None}
        assert "include_name" in kwargs, "a configure call reflects the other chain's tables"
        assert "include_object" in kwargs, "a configure call can still propose creating an enterprise table"
        version_table = kwargs.get("version_table")
        assert isinstance(version_table, ast.Name) and version_table.id == "VERSION_TABLE", (
            "a configure call does not name this chain's own version table"
        )
