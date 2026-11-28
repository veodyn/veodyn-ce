from typing import Any

from veodyn_api.services.ai_viz_choice import VIZ_FIELD_DESCRIPTION

NO_QUERY = 0


def outline_schema(*, can_write: bool) -> dict[str, Any]:
    section: dict[str, Any] = {
        "title": {"type": "string", "description": "A short section heading."},
        "intent": {
            "type": "string",
            "description": "One sentence: what this section shows and why it belongs in the report.",
        },
        "queryId": {
            "type": "integer",
            "description": "The id of a query from the list that backs this section, or 0 if none fits.",
        },
        "suggested": {
            "type": "boolean",
            "description": "True for an optional extra section the reader can toggle on.",
        },
    }
    required = ["title", "intent", "queryId", "suggested"]
    if can_write:
        section["datasetTable"] = {
            "type": "string",
            "description": (
                "For a section NO query in the list answers: the `table` of one dataset from the catalog, "
                "copied exactly, with `intent` saying what the SQL must do. Leave out when queryId names "
                "a query."
            ),
        }
        section["vizChoiceId"] = {"type": "string", "description": f"For a NEW query: {VIZ_FIELD_DESCRIPTION}"}
        required = ["title", "intent", "suggested"]
    return {
        "type": "object",
        "properties": {
            "goal": {"type": "string", "description": "The goal restated in one clear sentence."},
            "sections": {
                "type": "array",
                "maxItems": 8,
                "items": {"type": "object", "properties": section, "required": required},
            },
        },
        "required": ["goal", "sections"],
    }
