import json
from datetime import date, datetime


def to_fixed_table(column_names, column_types, records):
    columns = [{"name": n, "friendly_name": n, "type": column_types[n]} for n in column_names]
    rows = [{n: _fixed_cell(record.get(n)) for n in column_names} for record in records]
    return columns, rows


def _fixed_cell(value):
    if isinstance(value, (dict, list)):
        return json.dumps(value, default=str)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value
