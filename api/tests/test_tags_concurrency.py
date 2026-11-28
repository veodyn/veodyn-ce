import threading
from collections.abc import Callable, Iterator

import pytest
from sqlalchemy import Engine, delete, select
from sqlalchemy.orm import Session

from tests.fixture_objects import FIXTURE_KIND, Widget
from veodyn_api.services import tags as tag_service

ORG = "default"
OBJECT_ID = "on-time-performance"
KIND = FIXTURE_KIND

BLOCKED_FOR = 1.0
FINISHES_IN = 15.0


@pytest.fixture
def open_session(engine: Engine, db: Session) -> Iterator[Callable[[], Session]]:
    opened: list[Session] = []

    def _open() -> Session:
        session = Session(bind=engine, expire_on_commit=False)
        opened.append(session)
        return session

    yield _open

    for session in opened:
        session.rollback()
        session.close()


class _Background:
    def __init__(self, work: Callable[[], None]) -> None:
        self._work = work
        self.started = threading.Event()
        self.error: Exception | None = None
        self.thread = threading.Thread(target=self._run, daemon=True)

    def _run(self) -> None:
        self.started.set()
        try:
            self._work()
        except Exception as exc:
            self.error = exc

    def start(self) -> "_Background":
        self.thread.start()
        assert self.started.wait(BLOCKED_FOR), "the second transaction never ran at all"
        return self

    def is_blocked(self) -> bool:
        self.thread.join(timeout=BLOCKED_FOR)
        return self.thread.is_alive()

    def finish(self) -> None:
        self.thread.join(timeout=FINISHES_IN)
        assert not self.thread.is_alive(), "the second transaction never came out of the lock"
        if self.error is not None:
            raise self.error


def _an_object() -> Widget:
    return Widget(org_slug=ORG, id=OBJECT_ID, name="On-Time Performance", owner_user_id=7)


def test_two_replaces_of_one_object_cannot_merge_into_a_union(open_session: Callable[[], Session]) -> None:
    first = open_session()
    second = open_session()

    tag_service.replace(first, ORG, "dataset", "trips", ["rail"])

    def _second_replace() -> None:
        tag_service.replace(second, ORG, "dataset", "trips", ["bus"])
        second.commit()

    background = _Background(_second_replace).start()
    assert background.is_blocked(), "the second replace ran while the first still held the object"

    first.commit()
    background.finish()

    assert tag_service.tags_for(open_session(), ORG, "dataset", "trips") == ["bus"]


def test_a_tag_write_cannot_survive_the_delete_it_raced(open_session: Callable[[], Session]) -> None:
    setup = open_session()
    setup.add(_an_object())
    setup.commit()

    deleting = open_session()
    tagging = open_session()
    exists = select(Widget.id).where(Widget.org_slug == ORG, Widget.id == OBJECT_ID)

    tag_service.forget_object(deleting, ORG, KIND, OBJECT_ID)
    deleting.execute(delete(Widget).where(Widget.org_slug == ORG, Widget.id == OBJECT_ID))

    def _late_tag_write() -> None:
        tag_service.replace(tagging, ORG, KIND, OBJECT_ID, ["rail"], exists)
        tagging.commit()

    background = _Background(_late_tag_write).start()
    assert background.is_blocked(), "the tag write ran while the delete still held the object"

    deleting.commit()
    background.finish()

    assert tag_service.tags_for(open_session(), ORG, KIND, OBJECT_ID) == []


def test_the_lock_key_is_stable_and_specific() -> None:
    key = tag_service._lock_key(ORG, "kpi", OBJECT_ID)

    assert key == tag_service._lock_key(ORG, "kpi", OBJECT_ID)
    assert key == -4810851191128023584
    assert len({tag_service._lock_key(ORG, kind, OBJECT_ID) for kind in ("kpi", "report", "dataset")}) == 3
    assert tag_service._lock_key("a", "b", "c") != tag_service._lock_key("ab", "", "c")
    assert tag_service._lock_key(ORG, "kpi", OBJECT_ID) != tag_service._lock_key("other", "kpi", OBJECT_ID)
