from pydantic import BaseModel, ConfigDict


class TagsIn(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"description": """The whole set for one object: a replace, not an add/remove pair."""}
    )
    tags: list[str]


class TagsOut(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "description": """What is actually stored, after normalization: `  Rail  ` comes back `rail`."""
        }
    )
    tags: list[str]


class TagCountOut(BaseModel):
    name: str
    count: int
