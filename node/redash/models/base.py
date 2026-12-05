import functools

from flask_sqlalchemy import SQLAlchemy
from flask_sqlalchemy.query import Query as BaseQuery
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import object_session
from sqlalchemy.pool import NullPool
from sqlalchemy_searchable import SearchQueryMixin, make_searchable, vectorizer

from redash import settings
from redash.utils import json_dumps, json_loads


def engine_options():
    options = {"json_serializer": json_dumps, "json_deserializer": json_loads}
    if settings.SQLALCHEMY_ENABLE_POOL_PRE_PING:
        options["pool_pre_ping"] = True
    if settings.SQLALCHEMY_DISABLE_POOL:
        options["poolclass"] = NullPool
        return options
    if settings.SQLALCHEMY_POOL_SIZE is not None:
        options["pool_size"] = settings.SQLALCHEMY_POOL_SIZE
    if settings.SQLALCHEMY_MAX_OVERFLOW is not None:
        options["max_overflow"] = settings.SQLALCHEMY_MAX_OVERFLOW
    return options


db = SQLAlchemy(session_options={"expire_on_commit": False}, engine_options=engine_options())
db.configure_mappers()

make_searchable(db.metadata, options={"regconfig": "pg_catalog.simple"})


class SearchBaseQuery(BaseQuery, SearchQueryMixin):
    pass


@vectorizer(db.Integer)
def integer_vectorizer(column):
    return db.func.cast(column, db.Text)


@vectorizer(UUID)
def uuid_vectorizer(column):
    return db.func.cast(column, db.Text)


Column = functools.partial(db.Column, nullable=False)

_gfk_types = {}


def gfk_type(cls):
    _gfk_types[cls.__tablename__] = cls
    return cls


class GFKBase:
    object_type = Column(db.String(255))
    object_id = Column(db.Integer)

    _object = None

    @property
    def object(self):
        session = object_session(self)
        if self._object or not session:
            return self._object
        else:
            object_class = _gfk_types[self.object_type]
            self._object = session.query(object_class).filter(object_class.id == self.object_id).first()
            return self._object

    @object.setter
    def object(self, value):
        self._object = value
        self.object_type = value.__class__.__tablename__
        self.object_id = value.id


key_definitions = settings.dynamic_settings.database_key_definitions((db.Integer, {}))


def key_type(name):
    return key_definitions[name][0]


def primary_key(name):
    key_type, kwargs = key_definitions[name]
    return Column(key_type, primary_key=True, **kwargs)
