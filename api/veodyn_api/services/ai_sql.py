import re

from veodyn_api.errors import ApiError, ErrorId
from veodyn_api.schemas.ai import AiDatasetIn, GenerateSqlIn, GenerateSqlOut
from veodyn_api.services.ai_capture_semantics import CAPTURE_SEMANTICS
from veodyn_api.services.llm import LlmClient, compact_json

SQL_SCHEMA = {
    "type": "object",
    "properties": {
        "sql": {"type": "string", "description": "One read-only ClickHouse SELECT statement, no trailing semicolon."},
        "rationale": {
            "type": "string",
            "description": "Two or three sentences: what the query does and which columns it reads. No markdown.",
        },
    },
    "required": ["sql", "rationale"],
}

SYSTEM = f"""You write ClickHouse SQL for a transportation data platform.

Rules you must follow:
- Answer with ONE statement. It must be a SELECT (a leading WITH clause is fine).
- Read only the table you are given. Never name another table, database or system table.
- Use only the columns you are given. Never invent a column.
- Never write INSERT, UPDATE, DELETE, DROP, ALTER, CREATE, TRUNCATE, ATTACH or
  SYSTEM, or any other statement that changes state.
- Always bound the result: add a LIMIT unless the query already aggregates to a handful of rows.
- Prefer readable SQL over clever SQL. An analyst reads and edits this.

The rationale explains the query to the analyst who will run it. State what it
measures and which columns it reads. Never claim a result: you have not run it.

{CAPTURE_SEMANTICS}"""

FORBIDDEN_BASE = (
    "insert|update|delete|drop|alter|create|truncate|grant|revoke|attach|detach|pragma|use|set|outfile|infile"
)
FORBIDDEN_CLICKHOUSE = "optimize|rename|system|kill|exchange|dict[a-z_]*"
FORBIDDEN = f"{FORBIDDEN_BASE}|{FORBIDDEN_CLICKHOUSE}"

FORBIDDEN_RE = re.compile(rf"\b({FORBIDDEN})\b", re.IGNORECASE)
FORBIDDEN_BASE_RE = re.compile(rf"\b({FORBIDDEN_BASE})\b", re.IGNORECASE)
CLAUSE_END = (
    "where|prewhere|group|having|order|limit|offset|settings|union|format"
    "|on|using|from|join|left|right|inner|full|cross|any|all|asof|semi|anti|global|array"
)
FROM_CLAUSE_RE = re.compile(
    rf"\b(?:from|join)\b(?P<items>.*?)(?=\b(?:{CLAUSE_END})\b|$)",
    re.IGNORECASE | re.DOTALL,
)
TABLE_ITEM_RE = re.compile(
    r"""
      (?P<call>[A-Za-z_][A-Za-z0-9_]*)\s*\(
    | `(?P<bt1>[^`]*)`(?:\s*\.\s*`(?P<bt2>[^`]*)`)?
    | "(?P<dq1>[^"]*)"(?:\s*\.\s*"(?P<dq2>[^"]*)")?
    | (?P<bare>[A-Za-z_][A-Za-z0-9_.]*)
    """,
    re.IGNORECASE | re.VERBOSE,
)
CTE_RE = re.compile(r"\b([A-Za-z_][A-Za-z0-9_]*)\s+as\s*\(", re.IGNORECASE)
QUERYABLE_TABLE_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$")


class UngroundedSql(Exception):
    pass


def _strip_noise(sql: str) -> str:
    out: list[str] = []
    index, length = 0, len(sql)

    while index < length:
        char = sql[index]

        if char == "'":
            out.append("''")
            index += 1
            while index < length:
                if sql[index] == "\\" and index + 1 < length:
                    index += 2
                    continue
                if sql[index] == "'":
                    if index + 1 < length and sql[index + 1] == "'":
                        index += 2
                        continue
                    index += 1
                    break
                index += 1
            continue

        if sql.startswith("--", index):
            while index < length and sql[index] != "\n":
                index += 1
            out.append(" ")
            continue

        if sql.startswith("/*", index):
            end = sql.find("*/", index + 2)
            index = length if end == -1 else end + 2
            out.append(" ")
            continue

        out.append(char)
        index += 1

    return "".join(out)


def _has_top_level_comma(items: str) -> bool:
    depth = 0
    for char in items:
        if char == "(":
            depth += 1
        elif char == ")":
            depth = max(0, depth - 1)
        elif char == "," and depth == 0:
            return True
    return False


def _referenced_tables(noise_free: str) -> tuple[set[str], list[str]]:
    names: set[str] = set()
    calls: list[str] = []

    for clause in FROM_CLAUSE_RE.finditer(noise_free):
        items = clause.group("items").lstrip()
        if items.startswith("("):
            continue
        item = TABLE_ITEM_RE.match(items)
        if item is None:
            continue
        if item.group("call"):
            calls.append(item.group("call").lower())
            continue
        parts = [
            part
            for part in (
                item.group("bt1"),
                item.group("bt2"),
                item.group("dq1"),
                item.group("dq2"),
            )
            if part
        ]
        name = ".".join(parts) if parts else (item.group("bare") or "")
        if name:
            names.add(name.lower().rstrip("."))

    return names, calls


def _table_names(table: str) -> set[str]:
    parts = [part for part in table.split(".") if part]
    return {table.lower(), parts[-1].lower()} if parts else {table.lower()}


def validate_sql(sql: str, dataset: AiDatasetIn) -> str:
    stripped = sql.strip().rstrip(";").strip()
    if not stripped:
        raise UngroundedSql("the statement was empty")

    noise_free = _strip_noise(stripped)
    if ";" in noise_free:
        raise UngroundedSql("the answer contained more than one statement")

    forbidden = FORBIDDEN_RE.search(noise_free)
    if forbidden:
        raise UngroundedSql(f"the statement used the forbidden keyword {forbidden.group(1).upper()}")

    head = noise_free.lstrip().lower()
    if not (head.startswith("select") or head.startswith("with")):
        raise UngroundedSql("the statement did not start with SELECT or WITH")

    for clause in FROM_CLAUSE_RE.finditer(noise_free):
        if _has_top_level_comma(clause.group("items")):
            raise UngroundedSql("the statement used a comma join; write an explicit JOIN instead")

    allowed = _table_names(dataset.table) | {match.group(1).lower() for match in CTE_RE.finditer(noise_free)}
    referenced, table_calls = _referenced_tables(noise_free)

    if table_calls:
        raise UngroundedSql(
            f"the statement read from {sorted(table_calls)[0]}(), but the only table it may read is {dataset.table}"
        )

    if not referenced:
        raise UngroundedSql(f"the statement did not read the requested table {dataset.table}")
    unexpected = referenced - allowed
    if unexpected:
        raise UngroundedSql(
            f"the statement read {sorted(unexpected)[0]}, but the only table it may read is {dataset.table}"
        )

    return stripped


def validate_generic_sql(sql: str) -> str:
    stripped = sql.strip().rstrip(";").strip()
    if not stripped:
        raise UngroundedSql("the statement was empty")

    noise_free = _strip_noise(stripped)
    if ";" in noise_free:
        raise UngroundedSql("the answer contained more than one statement")

    forbidden = FORBIDDEN_BASE_RE.search(noise_free)
    if forbidden:
        raise UngroundedSql(f"the statement used the forbidden keyword {forbidden.group(1).upper()}")

    head = noise_free.lstrip().lower()
    if not (head.startswith("select") or head.startswith("with")):
        raise UngroundedSql("the statement did not start with SELECT or WITH")

    return stripped


def _prompt(payload: GenerateSqlIn, retry_reason: str | None, profile_block: str | None = None) -> str:
    columns = [
        {"name": column.name, "type": column.type, **({"about": column.description} if column.description else {})}
        for column in payload.dataset.columns
    ]
    parts = [
        f"Table: {payload.dataset.table}",
        f"Columns: {compact_json(columns)}",
    ]
    if profile_block:
        parts.append(f"What this table currently holds: {profile_block}")
    parts.append(f"Request: {payload.prompt}")
    if payload.current_sql:
        parts.append(f"Edit this existing query rather than starting over:\n{payload.current_sql}")
    if retry_reason:
        parts.append(f"Your previous answer was rejected because {retry_reason}. Answer again, correctly.")
    return "\n\n".join(parts)


def generate_sql(llm: LlmClient, payload: GenerateSqlIn, *, profile_block: str | None = None) -> GenerateSqlOut:
    if not QUERYABLE_TABLE_RE.match(payload.dataset.table.strip()):
        raise ApiError(
            ErrorId.AI_DATASET_NOT_QUERYABLE,
            f"{payload.dataset.table!r} is not a table a SQL statement can read",
            status_code=400,
        )

    reason: str | None = None
    for _ in range(2):
        answer = llm.structured(
            system=SYSTEM,
            prompt=_prompt(payload, reason, profile_block),
            schema=SQL_SCHEMA,
            tool_name="write_sql",
        )
        try:
            sql = validate_sql(str(answer.get("sql", "")), payload.dataset)
        except UngroundedSql as refused:
            reason = str(refused)
            continue
        rationale = str(answer.get("rationale", "")).strip()
        return GenerateSqlOut(sql=sql, rationale=rationale or "Generated from the dataset schema.")

    raise ApiError(ErrorId.AI_UNGROUNDED, f"the model did not produce usable SQL: {reason}", status_code=502)
