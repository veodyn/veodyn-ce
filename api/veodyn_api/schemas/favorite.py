from pydantic import ConfigDict, RootModel


class FavoritesOut(RootModel[dict[str, list[str]]]):
    model_config = ConfigDict(
        json_schema_extra={
            "description": """The caller's own starred ids, keyed by object type.

One key per registered favoritable kind, always, and an empty list where
there are no stars: a person with no favorites has an empty set, not an
unknown one, and a client that has to tell those apart will get it wrong."""
        }
    )
    pass
