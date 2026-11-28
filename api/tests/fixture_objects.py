from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import Float, Text, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

from veodyn_api.auth import Identity
from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.registry import (
    ObjectType,
    register_counter_provider,
    register_domain_key_provider,
    register_object_type,
    restored_registries,
)
from veodyn_api.schemas.catalog import HubCounterOut

FIXTURE_KIND = "widget"
"""The kind name. Deliberately not `kpi` or `report`: a community build has
neither, and a test that named one would be asserting against a kind the code
under test could only have got from a pack."""

SECOND_FIXTURE_KIND = "gadget"
"""A second kind, on the same table.

Not decoration: the tag vocabulary is shared ACROSS kinds, and one kind cannot
tell a global vocabulary from a per-kind one. `kpi` and `report` were the two
that made that assertion mean something and both left, so there have to be two
here as well. One table serves both, because a tag row is keyed
(org, object_type, object_id) and nothing about the vocabulary reads the object.
"""


class FixtureBase(DeclarativeBase):
    pass


class Widget(FixtureBase):
    __tablename__ = "fixture_widget"

    org_slug: Mapped[str] = mapped_column(Text, primary_key=True)
    id: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False, default="A Widget")
    owner_user_id: Mapped[int] = mapped_column(nullable=False, default=7)
    domain: Mapped[str | None] = mapped_column(Text, nullable=True)
    reading: Mapped[float | None] = mapped_column(Float, nullable=True)


def load_widget(db: Session, identity: Identity, object_id: str) -> Widget:
    widget = db.get(Widget, (identity.org_slug, object_id))
    if widget is None:
        raise ApiError(ErrorId.UNKNOWN_OBJECT_TYPE, f"no widget {object_id}", status_code=404)
    return widget


def authorize_widget_tag_write(db: Session, identity: Identity, object_id: str) -> None:
    widget = load_widget(db, identity, object_id)
    if widget.owner_user_id != identity.user_id and not identity.is_admin:
        raise ApiError(ErrorId.FORBIDDEN, "only the owner or an admin may tag this widget", status_code=403)


WIDGET_OBJECT_TYPE = ObjectType(
    kind=FIXTURE_KIND,
    not_found=ErrorId.UNKNOWN_OBJECT_TYPE,
    taggable=True,
    favoritable=True,
    model=Widget,
    authorize_tag_write=authorize_widget_tag_write,
)


GADGET_OBJECT_TYPE = ObjectType(
    kind=SECOND_FIXTURE_KIND,
    not_found=ErrorId.UNKNOWN_OBJECT_TYPE,
    taggable=True,
    favoritable=True,
    model=Widget,
    authorize_tag_write=authorize_widget_tag_write,
)


@contextmanager
def registered_fixture_kinds() -> Iterator[tuple[ObjectType, ObjectType]]:
    with restored_registries():
        register_object_type(WIDGET_OBJECT_TYPE)
        register_object_type(GADGET_OBJECT_TYPE)
        yield WIDGET_OBJECT_TYPE, GADGET_OBJECT_TYPE


def make_widget(
    db: Session,
    *,
    object_id: str = "w-1",
    org_slug: str = "default",
    owner_user_id: int = 7,
    name: str = "A Widget",
    domain: str | None = None,
    reading: float | None = None,
) -> Widget:
    widget = Widget(
        org_slug=org_slug,
        id=object_id,
        name=name,
        owner_user_id=owner_user_id,
        domain=domain,
        reading=reading,
    )
    db.add(widget)
    db.commit()
    return widget


def widget_counters(db: Session, org_slug: str, key: str) -> list[HubCounterOut]:
    rows = db.execute(select(Widget).where(Widget.org_slug == org_slug, Widget.domain == key)).scalars().all()
    return [HubCounterOut(label=row.name, value=row.reading, kpi_id=row.id) for row in rows if row.reading is not None]


def widget_domain_keys(db: Session, org_slug: str) -> set[str]:
    rows = db.execute(select(Widget.domain).where(Widget.org_slug == org_slug)).scalars().all()
    return {domain for domain in rows if domain}


@contextmanager
def registered_fixture_hub() -> Iterator[None]:
    with restored_registries():
        register_counter_provider(widget_counters)
        register_domain_key_provider(widget_domain_keys)
        yield
