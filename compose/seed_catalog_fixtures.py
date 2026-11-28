from __future__ import annotations

import re

_ENV_REF = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}")

_TOKEN = re.compile(r"__[A-Za-z][A-Za-z0-9_]*__")


def expand(value, environ):
    if isinstance(value, str):
        return _ENV_REF.sub(lambda m: environ.get(m.group(1)) or (m.group(2) or ""), value)
    if isinstance(value, dict):
        return {key: expand(item, environ) for key, item in value.items()}
    if isinstance(value, list):
        return [expand(item, environ) for item in value]
    return value


def substitute(text, tokens):
    for token, value in tokens.items():
        text = text.replace(token, value)
    leftover = sorted(set(_TOKEN.findall(text)))
    if leftover:
        raise RuntimeError(f"fixture refers to tokens nothing defines: {', '.join(leftover)}")
    return text


def split_statements(sql):
    without_comments = re.sub(r"(?m)^\s*--.*$", "", sql)
    return [part.strip() for part in without_comments.split(";") if part.strip()]
