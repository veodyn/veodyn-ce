import hashlib
import re
import sys

EXIT_CANNOT_CHECK = 2

MIN_HARVESTED_TERMS = 10

_DOMAIN_SAFE = re.compile(r"^[A-Za-z0-9.-]+$")


def _fail_to_check(message):
    print(f"check-clean-tree: {message}", file=sys.stderr)
    sys.exit(EXIT_CANNOT_CHECK)


def harvest_terms(root, sources):
    terms = []
    for rel_path, symbol, extraction, _reason in sources:
        path = root / rel_path
        if not path.is_file():
            _fail_to_check(
                f"identity term source {rel_path} is gone. Its terms were this gate's only "
                "knowledge of what to look for, so this is a disarmed gate, not a clean tree. "
                "If the source left on purpose, this gate's declarations change in the same commit."
            )
        text = path.read_text(encoding="utf-8", errors="replace")
        if extraction == "regex-array":
            found = re.findall(r"^\s*/(.+?)/[a-z]*\s*,\s*$", text, re.M)
        elif extraction == "string-array":
            arrays = re.findall(r"for \(const \w+ of \[(.*?)\]\)", text, re.S)
            found = [re.escape(item) for item in re.findall(r"'([^']+)'", arrays[0])] if arrays else []
        else:
            _fail_to_check(f"unknown extraction {extraction!r} declared for {rel_path}")
        for pattern in found:
            terms.append((len(terms), f"{symbol} in {rel_path}", pattern))
    return terms


def term_fingerprint(terms):
    joined = "\n".join(f"{index}:{pattern}" for index, _source, pattern in terms)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()[:16]


_TEST_AFFIX = re.compile(r"^test[_-]|[._-]test$")

_ALLOWED_QUALIFIERS = ("", "test")


def _bucket_matcher(kind, value, terms):
    if kind == "prefix":
        return (lambda path: path.startswith(value)), f"prefix {value!r}"
    if kind == "path-shape":
        shape = re.compile(value)
        return (lambda path: shape.search(path) is not None), f"path shape {value!r}"
    if kind == "name-is-a-term":
        home = re.compile(value)
        stems = [re.compile(pattern, re.I) for _index, _source, pattern in terms]

        def matches(path):
            if home.search(path) is None:
                return False
            name = path.rsplit("/", 1)[-1]
            parts = name.split(".")
            qualifier = ".".join(parts[1:-1]) if len(parts) > 1 else ""
            if qualifier not in _ALLOWED_QUALIFIERS:
                return False
            stem = _TEST_AFFIX.sub("", parts[0])
            return any(stem_pattern.fullmatch(stem) for stem_pattern in stems)

        return matches, f"a file name that is itself a harvested term, under {value!r}"
    _fail_to_check(f"unknown bucket selector kind {kind!r}; see clean_tree_identity_buckets.py")


def compile_buckets(buckets, terms):
    compiled = []
    for (kind, value), label, status, reason in buckets:
        matches, where = _bucket_matcher(kind, value, terms)
        compiled.append((matches, label, status, reason, where))
    return tuple(compiled)


def build_matchers(terms, manifest):
    try:
        combined = re.compile("|".join(f"(?P<t{index}>{pattern})" for index, _s, pattern in terms), re.I)
    except re.error as error:
        _fail_to_check(f"harvested terms do not compile as a regex: {error}")
    domains = "|".join(pattern for _i, _s, pattern in terms if _DOMAIN_SAFE.match(pattern))
    rules = []
    for rule_id, template, meaning, remedy in manifest.PATTERN_RULES:
        expanded = template.replace(manifest.TERMS_TOKEN, domains)
        rules.append((rule_id, re.compile(expanded, re.I), meaning, remedy))
    return combined, rules
