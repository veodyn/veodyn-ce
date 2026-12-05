from inspect import isclass

import sqlalchemy as sa
from sqlalchemy.orm import mapperlib
from sqlalchemy.orm.properties import ColumnProperty
from sqlalchemy.orm.util import AliasedClass, AliasedInsp
from sqlalchemy.sql.expression import asc, desc, nullslast


def get_query_descriptor(query, entity, attr):
    if attr in query_labels(query):
        return attr
    else:
        entity = get_query_entity_by_alias(query, entity)
        if entity:
            descriptor = get_descriptor(entity, attr)
            if hasattr(descriptor, "property") and isinstance(descriptor.property, sa.orm.RelationshipProperty):
                return
            return descriptor


def is_entity_description(description):
    return isinstance(description["expr"], (type, AliasedClass))


def query_labels(query):
    return [d["name"] for d in query.column_descriptions if not is_entity_description(d) and d["name"]]


def get_query_entity_by_alias(query, alias):
    entities = get_query_entities(query)
    if not alias:
        return entities[0]
    for entity in entities:
        if isinstance(entity, sa.orm.util.AliasedClass):
            name = sa.inspect(entity).name
        else:
            name = get_mapper(entity).tables[0].name
        if name == alias:
            return entity


def get_query_entities(query):
    exprs = [
        d["expr"] if is_labeled_query(d["expr"]) or isinstance(d["expr"], sa.Column) else d["entity"]
        for d in query.column_descriptions
    ]
    return [get_query_entity(expr) for expr in exprs] + get_joined_entities(query)


def get_joined_entities(query):
    entities = [get_join_target_entity(target) for target, *_ in query._legacy_setup_joins]
    return [entity for entity in entities if entity is not None]


def get_join_target_entity(target):
    if isinstance(target, sa.orm.attributes.QueryableAttribute) and isinstance(
        target.property, sa.orm.RelationshipProperty
    ):
        target = target.property.entity
    info = getattr(target, "_annotations", {}).get("parententity") or sa.inspect(target, raiseerr=False)
    if isinstance(info, AliasedInsp):
        return info.entity
    if isinstance(info, sa.orm.Mapper):
        return info.class_
    return None


def is_labeled_query(expr):
    return isinstance(expr, sa.sql.elements.Label) and isinstance(
        list(expr.base_columns)[0], (sa.sql.selectable.Select, sa.sql.selectable.ScalarSelect)
    )


def get_query_entity(expr):
    if isinstance(expr, sa.orm.attributes.InstrumentedAttribute):
        return expr.parent.class_
    elif isinstance(expr, sa.Column):
        return expr.table
    elif isinstance(expr, AliasedInsp):
        return expr.entity
    return expr


def get_mapper(mixed):
    if isinstance(mixed, sa.Column):
        mixed = mixed.table
    if isinstance(mixed, sa.orm.Mapper):
        return mixed
    if isinstance(mixed, sa.orm.util.AliasedClass):
        return sa.inspect(mixed).mapper
    if isinstance(mixed, sa.sql.selectable.Alias):
        mixed = mixed.element
    if isinstance(mixed, AliasedInsp):
        return mixed.mapper
    if isinstance(mixed, sa.orm.attributes.InstrumentedAttribute):
        mixed = mixed.class_
    if isinstance(mixed, sa.Table):
        mappers = [
            mapper for registry in mapperlib._all_registries() for mapper in registry.mappers if mixed in mapper.tables
        ]
        if len(mappers) > 1:
            raise ValueError("Multiple mappers found for table '%s'." % mixed.name)
        elif not mappers:
            raise ValueError("Could not get mapper for table '%s'." % mixed.name)
        else:
            return mappers[0]
    if not isclass(mixed):
        mixed = type(mixed)
    return sa.inspect(mixed)


def get_polymorphic_mappers(mixed):
    if isinstance(mixed, AliasedInsp):
        return mixed.with_polymorphic_mappers
    else:
        return mixed.polymorphic_map.values()


def get_descriptor(entity, attr):
    mapper = sa.inspect(entity)
    for key, descriptor in get_all_descriptors(mapper).items():
        if attr == key:
            prop = descriptor.property if hasattr(descriptor, "property") else None
            if isinstance(prop, ColumnProperty):
                if isinstance(entity, sa.orm.util.AliasedClass):
                    for c in mapper.selectable.c:
                        if c.key == attr:
                            return c
                else:
                    return getattr(prop.parent.class_, attr)
            else:
                if isinstance(entity, sa.orm.util.AliasedClass):
                    return getattr(entity, attr)
                try:
                    return getattr(mapper.class_, attr)
                except AttributeError:
                    pass


def get_all_descriptors(expr):
    if isinstance(expr, sa.sql.selectable.Selectable):
        return expr.c
    insp = sa.inspect(expr)
    try:
        polymorphic_mappers = get_polymorphic_mappers(insp)
    except sa.exc.NoInspectionAvailable:
        return get_mapper(expr).all_orm_descriptors
    else:
        attrs = dict(get_mapper(expr).all_orm_descriptors)
        for submapper in polymorphic_mappers:
            for key, descriptor in submapper.all_orm_descriptors.items():
                if key not in attrs:
                    attrs[key] = descriptor
        return attrs


class QuerySorterException(Exception):
    pass


class QuerySorter:
    def __init__(self, silent=True, separator="-"):
        self.separator = separator
        self.silent = silent

    def assign_order_by(self, entity, attr, func):
        expr = get_query_descriptor(self.query, entity, attr)
        if expr is not None:
            return self.query.order_by(nullslast(func(expr)))
        if not self.silent:
            raise QuerySorterException("Could not sort query with expression '%s'" % attr)
        return self.query

    def parse_sort_arg(self, arg):
        if arg[0] == self.separator:
            func = desc
            arg = arg[1:]
        else:
            func = asc
        parts = arg.split(self.separator)
        return {
            "entity": parts[0] if len(parts) > 1 else None,
            "attr": parts[1] if len(parts) > 1 else arg,
            "func": func,
        }

    def __call__(self, query, *args):
        self.query = query
        for sort in args:
            if not sort:
                continue
            self.query = self.assign_order_by(**self.parse_sort_arg(sort))
        return self.query


def sort_query(query, *args, **kwargs):
    return QuerySorter(**kwargs)(query, *args)
