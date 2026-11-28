from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory

from migrations.ownership import CE_TABLES
from tests.migration_chains import (
    CE_HISTORICAL_TABLE_NAMES,
    EE_TABLES,
    ce_config,
    ce_version_files,
    declared_revisions,
    ee_config,
    ee_version_files,
    tables_touched,
)
from tests.migration_revisions import CE_HEAD, CE_REVISIONS, CE_SHIPPED_IDS, EE_REVISIONS

SPLIT_IDS = frozenset(f"{number:04d}" for number in range(1, 11))
"""The ten revisions that were one chain before the split, as a literal.

Derived from the two tuples instead, it would assert nothing: they are what
the two halves of this comparison are already checked against.
"""


def walked(config: Config, head: str) -> list[str]:
    script = ScriptDirectory.from_config(config)
    return [revision.revision for revision in script.walk_revisions("base", head)]


def test_the_community_chain_is_linear_from_one_root_to_one_head() -> None:
    script = ScriptDirectory.from_config(ce_config())

    assert list(script.get_heads()) == [CE_HEAD], f"expected one community head, got {script.get_heads()}"
    assert list(script.get_bases()) == ["0005"], f"expected one community root, got {script.get_bases()}"
    assert walked(ce_config(), CE_HEAD) == list(CE_REVISIONS)


def test_no_shipped_community_revision_id_was_renumbered() -> None:
    missing = CE_SHIPPED_IDS - set(CE_REVISIONS)

    assert missing == set(), f"shipped revision id(s) {sorted(missing)} are no longer in the community chain"


def test_the_enterprise_chain_is_linear_and_walks_into_no_community_revision() -> None:
    script = ScriptDirectory.from_config(ee_config())
    head = EE_REVISIONS[0]

    assert list(script.get_heads()) == [head], f"expected one enterprise head, got {script.get_heads()}"
    assert list(script.get_bases()) == ["0001"], f"expected one enterprise root, got {script.get_bases()}"
    assert walked(ee_config(), head) == list(EE_REVISIONS)


def test_every_community_parent_is_a_community_revision() -> None:
    declared = declared_revisions(ce_version_files())

    assert set(declared) == set(CE_REVISIONS)
    for revision, parent in sorted(declared.items()):
        assert parent is None or parent in declared, f"{revision} revises {parent}, which is not a community revision"


def test_every_enterprise_parent_is_an_enterprise_revision() -> None:
    declared = declared_revisions(ee_version_files())

    assert set(declared) == set(EE_REVISIONS)
    for revision, parent in sorted(declared.items()):
        assert parent is None or parent in declared, f"{revision} revises {parent}, not an enterprise revision"


def test_no_revision_id_changed_when_the_chain_split() -> None:
    community = set(declared_revisions(ce_version_files()))
    enterprise = set(declared_revisions(ee_version_files()))

    assert len(enterprise) == len(EE_REVISIONS), "the enterprise revisions are not in the pack"
    for original in sorted(SPLIT_IDS):
        assert original in community or original in enterprise, f"{original} is declared by neither chain"


def test_the_community_revision_files_are_exactly_the_community_chain() -> None:
    assert set(declared_revisions(ce_version_files())) == set(CE_REVISIONS)
    assert {path.name.split("_")[0] for path in ce_version_files()} == set(CE_REVISIONS)


@pytest.mark.parametrize("path", ce_version_files(), ids=lambda path: path.name)
def test_no_community_revision_touches_an_enterprise_table(path: Path) -> None:
    touched = tables_touched(path.read_text())

    assert not touched & EE_TABLES, f"{path.name} touches {sorted(touched & EE_TABLES)}"
    assert touched <= CE_HISTORICAL_TABLE_NAMES, (
        f"{path.name} touches {sorted(touched - CE_HISTORICAL_TABLE_NAMES)}, which no allowlist claims"
    )


def test_no_enterprise_revision_touches_a_community_table() -> None:
    paths = ee_version_files()

    assert len(paths) == len(EE_REVISIONS), "an empty directory touches nothing, which is not the claim"
    for path in paths:
        touched = tables_touched(path.read_text())

        assert not touched & CE_TABLES, f"{path.name} touches {sorted(touched & CE_TABLES)}"
        assert touched <= EE_TABLES, f"{path.name} touches {sorted(touched - EE_TABLES)}, which no allowlist claims"
