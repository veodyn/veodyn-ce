import re
from pathlib import Path

_DEPLOY_CONFIG_SUFFIXES = {".yml", ".yaml", ".sh", ".env", ".cfg", ".ini", ".toml", ".conf"}


def looks_like_deploy_config_file(rel_path):
    name = Path(rel_path).name
    if name.startswith(".env"):
        return True
    suffix = Path(rel_path).suffix
    if suffix in _DEPLOY_CONFIG_SUFFIXES:
        return True
    return suffix == ""


_SECRET_KEY_RE = re.compile(r"(password|passwd|secret|token|api[-_]?key)", re.IGNORECASE)

_NON_SECRET_KEY_SUFFIXES = ("name", "maxage", "enabled")

_NON_SECRET_EXACT_KEYS = frozenset(
    {"existingsecret", "existingsecretkey", "existingtoken", "onepassworditempath", "id-token"}
)


def _looks_like_secret_key(key):
    if not _SECRET_KEY_RE.search(key):
        return False
    lowered = key.lower()
    if lowered in _NON_SECRET_EXACT_KEYS:
        return False
    return not any(lowered.endswith(suffix) for suffix in _NON_SECRET_KEY_SUFFIXES)


_QUOTED_OR_TOKEN = r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|\S+'

_YAML_ASSIGNMENT_RE = re.compile(
    r"""^\s*(?:-\s*)?['"]?(?P<key>[A-Za-z][A-Za-z0-9_.\-]*)['"]?\s*:\s*
        (?P<value>"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s#][^\n#]*?)
        \s*(?:\#.*)?$""",
    re.VERBOSE,
)

_SHELL_ASSIGNMENT_RE = re.compile(
    r"""(?:^|[\s;])(?P<key>[A-Za-z_][A-Za-z0-9_]*)=(?P<value>""" + _QUOTED_OR_TOKEN + r""")"""
)

_FLAG_ASSIGNMENT_RE = re.compile(
    r"""--(?P<key>[A-Za-z][A-Za-z0-9_-]*)(?:=|\s+)(?P<value>""" + _QUOTED_OR_TOKEN + r""")"""
)

_ASSIGNMENT_PATTERNS = (_YAML_ASSIGNMENT_RE, _SHELL_ASSIGNMENT_RE, _FLAG_ASSIGNMENT_RE)

_URI_CREDENTIAL_RE = re.compile(
    r"""[A-Za-z][A-Za-z0-9+.\-]*://(?P<user>[^:/@\s"']*):(?P<password>[^@/\s"']+)@"""
)

_LITERAL_VALUE_RE = re.compile(r"^[\w!@#%^&*+=./:,~-]+$")

_SHELL_EXPANSION_RE = re.compile(r"^\$\{(?:[A-Za-z_][A-Za-z0-9_]*|[0-9]+)(?::-(?P<default>.*))?\}$")
_BARE_VAR_RE = re.compile(r"^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?$")
_HELM_TEMPLATE_RE = re.compile(r"^\{\{.*\}\}$")

_EMPTY_VALUES = {"", "null", "~", "none"}

_PLACEHOLDER_RE = re.compile(
    r"""^(
        change_?me\w* |
        put_\w* |
        <[^>]*> |
        x{3,} |
        \*{3,} |
        example\w*
    )$""",
    re.IGNORECASE | re.VERBOSE,
)

_MIN_VALUE_LEN = 5


def _strip_quotes(value):
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        return value[1:-1]
    return value


def _resolve_literal(raw_value):
    value = _strip_quotes(raw_value)

    if value.lower().startswith("secret:"):
        return None
    if _HELM_TEMPLATE_RE.match(value):
        return None

    expansion = _SHELL_EXPANSION_RE.match(value)
    if expansion:
        default = expansion.group("default")
        if default is None:
            return None
        return _strip_quotes(default)

    if _BARE_VAR_RE.match(value):
        return None

    return value


def _is_placeholder(value):
    if value.lower() in _EMPTY_VALUES:
        return True
    return bool(_PLACEHOLDER_RE.match(value.strip()))


def _resolved_and_valid(raw_value):
    literal = _resolve_literal(raw_value)
    if literal is None:
        return None
    if _is_placeholder(literal):
        return None
    if len(literal) < _MIN_VALUE_LEN:
        return None
    if not _LITERAL_VALUE_RE.match(literal):
        return None
    return literal


def password_shaped_findings_in_line(line):
    if line.lstrip().startswith("#"):
        return
    seen_spans = set()
    for pattern in _ASSIGNMENT_PATTERNS:
        for match in pattern.finditer(line):
            span = match.span()
            if span in seen_spans:
                continue
            key = match.group("key")
            if not _looks_like_secret_key(key):
                continue
            literal = _resolved_and_valid(match.group("value"))
            if literal is None:
                continue
            seen_spans.add(span)
            yield f"assignment for key {key!r}", literal

    for match in _URI_CREDENTIAL_RE.finditer(line):
        span = match.span("password")
        if span in seen_spans:
            continue
        literal = _resolved_and_valid(match.group("password"))
        if literal is None:
            continue
        seen_spans.add(span)
        yield f"connection URI password (user {match.group('user')!r})", literal
