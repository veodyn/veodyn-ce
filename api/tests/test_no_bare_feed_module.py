from pathlib import Path

PACKAGE = Path(__file__).resolve().parent.parent / "veodyn_api"


def test_no_bare_feed_module() -> None:
    offenders = sorted(
        str(path.relative_to(PACKAGE))
        for path in PACKAGE.rglob("*.py")
        if path.name == "feeds.py" or path.name.startswith("feed_")
    )
    assert offenders == [], f"modules named for an ambiguous 'feed': {offenders}"
