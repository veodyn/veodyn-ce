import json
from pathlib import Path

FIELD_VOCABULARY_PATH = Path(__file__).resolve().parents[2] / "app" / "src" / "lib" / "published-feed-fields.json"

FIELD_VOCABULARY = json.loads(FIELD_VOCABULARY_PATH.read_text())


def required(standard: str, entity: str) -> list[str]:
    return list(FIELD_VOCABULARY[standard][entity]["required"])


def offered(standard: str, entity: str) -> list[str]:
    entry = FIELD_VOCABULARY[standard][entity]
    return list(entry["required"]) + list(entry["optional"])
