import io

from redash.query_runner import (
    TYPE_BOOLEAN,
    TYPE_DATETIME,
    TYPE_FLOAT,
    TYPE_INTEGER,
    TYPE_STRING,
    guess_type,
)

TABLE_SUFFIX = ".txt"

DEFAULT_MAX_ROWS = 100000
MAX_ROWS_CEILING = 1000000

MAX_UNCOMPRESSED_BYTES = 500 * 1024 * 1024
MAX_COMPRESSION_RATIO = 200
RATIO_FLOOR_BYTES = 1024
MAX_ARCHIVE_MEMBERS = 1000


def too_large_message(safe_url, limit):
    return f"GTFS archive from {safe_url} expands to more than {limit} bytes"


def parse_max_rows(value):
    if value is None or value == "":
        return DEFAULT_MAX_ROWS, None
    invalid = f"Static GTFS: 'max_rows' must be a whole number between 1 and {MAX_ROWS_CEILING}, got {value!r}"
    if isinstance(value, bool) or (isinstance(value, float) and not value.is_integer()):
        return None, invalid
    try:
        rows = int(value)
    except (TypeError, ValueError):
        return None, invalid
    if rows < 1 or rows > MAX_ROWS_CEILING:
        return None, invalid
    return rows, None


def check_archive_bounds(archive, safe_url):
    infos = archive.infolist()
    if len(infos) > MAX_ARCHIVE_MEMBERS:
        raise ValueError(
            f"GTFS archive from {safe_url} holds {len(infos)} members, over the {MAX_ARCHIVE_MEMBERS} limit"
        )

    total = 0
    for info in infos:
        if info.compress_size >= RATIO_FLOOR_BYTES and info.file_size > info.compress_size * MAX_COMPRESSION_RATIO:
            ratio = info.file_size // info.compress_size
            raise ValueError(
                f"GTFS archive from {safe_url} member {info.filename!r} expands {ratio}:1, "
                f"over the {MAX_COMPRESSION_RATIO}:1 limit"
            )
        total += info.file_size
        if total > MAX_UNCOMPRESSED_BYTES:
            raise ValueError(too_large_message(safe_url, MAX_UNCOMPRESSED_BYTES))


class DecompressionBudget:
    def __init__(self, safe_url, limit=None):
        self.safe_url = safe_url
        self.limit = MAX_UNCOMPRESSED_BYTES if limit is None else limit
        self.used = 0

    def spend(self, count):
        self.used += count
        if self.used > self.limit:
            raise ValueError(too_large_message(self.safe_url, self.limit))


class CountingReader(io.RawIOBase):
    def __init__(self, stream, budget):
        self.stream = stream
        self.budget = budget

    def readable(self):
        return True

    def readinto(self, buffer):
        chunk = self.stream.read(len(buffer))
        self.budget.spend(len(chunk))
        buffer[: len(chunk)] = chunk
        return len(chunk)

    def close(self):
        try:
            self.stream.close()
        finally:
            super().close()


def table_name_for(filename):
    base = filename.split("/")[-1]
    if base.startswith(".") or not base.lower().endswith(TABLE_SUFFIX):
        return None
    return base[: -len(TABLE_SUFFIX)]


def table_members(archive):
    members = {}
    for info in archive.infolist():
        if info.is_dir():
            continue
        name = table_name_for(info.filename)
        if name is None:
            continue
        if name in members:
            raise ValueError(f"GTFS archive has two members for table {name!r}: {members[name]} and {info.filename}")
        members[name] = info.filename
    return members


def open_table(archive, member, budget):
    reader = CountingReader(archive.open(member), budget)
    return io.TextIOWrapper(io.BufferedReader(reader), encoding="utf-8-sig", newline="")


def matches(record, filters, fields):
    for field, wanted in filters.items():
        if field not in fields:
            return False
        values = wanted if isinstance(wanted, list) else [wanted]
        value = record.get(field)
        if ("" if value is None else str(value)) not in [str(wanted_value) for wanted_value in values]:
            return False
    return True


def merge_types(current, guessed):
    if current is None or current == guessed:
        return guessed
    if {current, guessed} == {TYPE_INTEGER, TYPE_FLOAT}:
        return TYPE_FLOAT
    return TYPE_STRING


def column_type_for(field, records):
    if field.endswith("_id"):
        return TYPE_STRING
    column_type = None
    for record in records:
        value = record.get(field) or ""
        if value == "":
            continue
        guessed = guess_type(value)
        column_type = merge_types(column_type, TYPE_STRING if guessed == TYPE_DATETIME else guessed)
        if column_type == TYPE_STRING:
            return TYPE_STRING
    return column_type or TYPE_STRING


def coerce(value, column_type):
    if value == "" or value is None:
        return None
    try:
        if column_type == TYPE_INTEGER:
            return int(value)
        if column_type == TYPE_FLOAT:
            return float(value)
        if column_type == TYPE_BOOLEAN:
            return value.strip().lower() == "true"
    except (ValueError, OverflowError):
        return value
    return value


def typed_result(fields, records):
    columns = [{"name": field, "friendly_name": field, "type": column_type_for(field, records)} for field in fields]
    rows = [
        {column["name"]: coerce(record[column["name"]], column["type"]) for column in columns} for record in records
    ]
    return columns, rows
