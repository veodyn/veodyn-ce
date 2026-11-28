import base64
import binascii
import datetime
import hashlib
import hmac
import json
import os
import re
import secrets
import tempfile
from collections import namedtuple
from pathlib import Path
from urllib.parse import unquote, urlsplit

FORMAT_VERSION = 1
ALGORITHM = "hmac-sha256"
MIN_LENGTH = 8
MIN_PIECE_LENGTH = 16
MIN_URL_TOKEN_LENGTH = 16

Record = namedtuple("Record", "label value sources live")

NON_SECRET_KEY = re.compile(
    r"(?i)(^|[_.\-])(host|hostname|port|user|username|login|db|database|dbname|name|region|bucket|"
    r"endpoint|domain|email|env|environment|namespace|scheme|protocol|org|organization|project|"
    r"cluster|mode|version|level|path|dir|timeout|enabled|crt|cert|pem|type|kind|id|uri)$"
)
ACCESS_KEY_ID = re.compile(r"(?i)access[_-]?key[_-]?id$")
CERTIFICATE_KEY = re.compile(r"(?i)(^|[_.\-])(ca|tls)\.crt$|\.crt$")
BOOLEAN_WORDS = {"true", "false", "yes", "no", "on", "off", "enabled", "disabled", "none", "null"}
COMMON_USERNAMES = {"postgres", "default", "admin", "root", "redash", "readonly", "clickhouse"}
HOSTNAME = re.compile(r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(\.[A-Za-z0-9-]{1,63})+$")
EMAIL = re.compile(r"^[^@\s]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
DIGITS = re.compile(r"^[0-9.,:+-]+$")
PEM_BLOCK = re.compile(r"-----BEGIN ([A-Z0-9 ]+)-----(.*?)-----END \1-----", re.S)
ENV_LINE = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*?)\s*$")
WHITESPACE = re.compile(r"\s")
PEM_SUFFIX = "[pem line"
DIGEST_BYTES = 16
SECRET_NAMED_KEY = re.compile(r"(?i)pass|pwd|secret|token|key|auth|cred|cookie|salt|private|signature|dsn|conn")
PLACEHOLDER = re.compile(r"(?i)^(x+|\*+|replace[_-]?me.*|change[_-]?me.*|placeholder.*|your[_-].*|example.*|dummy.*|todo.*)$")


def _is_url_without_credentials(value):
    if "://" not in value:
        return False
    parts = urlsplit(value)
    if parts.password or parts.query or parts.fragment:
        return False
    return all(len(segment) < MIN_URL_TOKEN_LENGTH for segment in parts.path.split("/"))


def is_obvious_non_secret(key, value):
    if len(value) < MIN_LENGTH:
        return True
    lowered = value.lower()
    if lowered in BOOLEAN_WORDS or lowered in COMMON_USERNAMES or DIGITS.match(value) or PLACEHOLDER.match(value):
        return True
    if (HOSTNAME.match(value) and value.rsplit(".", 1)[1].isalpha()) or EMAIL.match(value):
        return True
    if _is_url_without_credentials(value):
        return True
    return bool(NON_SECRET_KEY.search(key)) and not ACCESS_KEY_ID.search(key) and "://" not in value


def looks_random(piece):
    if len(piece) < MIN_PIECE_LENGTH or "$" in piece:
        return False
    classes = (str.islower, str.isupper, str.isdigit)
    present = sum(any(test(ch) for ch in piece) for test in classes)
    present += any(not ch.isalnum() for ch in piece)
    return present >= 3


def _gated(key, value):
    if SECRET_NAMED_KEY.search(key) and not NON_SECRET_KEY.search(key):
        return _leaf_components(key, value)
    if "://" in value:
        return [(s, p) for s, p in _leaf_components(key, value) if s == ":password"]
    return [("", value)] if looks_random(value) else []


def _json_leaves(node, trail):
    if isinstance(node, dict):
        for name, child in node.items():
            yield from _json_leaves(child, trail + (str(name),))
    elif isinstance(node, list):
        for index, child in enumerate(node):
            yield from _json_leaves(child, trail + (str(index),))
    elif isinstance(node, str):
        yield trail, node


def _decoded_auth(value):
    try:
        decoded = base64.b64decode(value, validate=True).decode()
    except (binascii.Error, UnicodeDecodeError, ValueError):
        return None
    return decoded.split(":", 1)[1] if ":" in decoded else None


def _structured(key, value):
    stripped = value.strip()
    if stripped[:1] in "{[":
        try:
            parsed = json.loads(stripped)
        except ValueError:
            return None
        found = []
        for trail, leaf in _json_leaves(parsed, ()):
            leaf_key = trail[-1] if trail else key
            if leaf_key == "auth":
                password = _decoded_auth(leaf)
                if password:
                    found.append(("/".join(trail) + ":password", password))
            found.extend(("/".join(trail) + suffix, part) for suffix, part in _gated(leaf_key, leaf))
        return found
    blocks = PEM_BLOCK.findall(value)
    if blocks:
        found = []
        for kind, body in blocks:
            if "CERTIFICATE" in kind or "PUBLIC KEY" in kind:
                continue
            lines = [line.strip() for line in body.splitlines() if len(line.strip()) >= MIN_PIECE_LENGTH]
            sampled = sorted({0, len(lines) // 2}) if lines else []
            found.extend((f"{PEM_SUFFIX} {n + 1}]", lines[n]) for n in sampled)
        return found
    if "\n" in stripped:
        found = []
        for number, line in enumerate(stripped.splitlines(), 1):
            match = ENV_LINE.match(line)
            if match:
                name, assigned = match.group(1), match.group(2).strip("'\"")
                found.extend((f"[{name}]" + suffix, part) for suffix, part in _gated(name, assigned))
            else:
                found.extend((f"[line {number}]", piece) for piece in line.split() if looks_random(piece))
        return found
    return None


def _leaf_components(key, value):
    if CERTIFICATE_KEY.search(key):
        return []
    structured = _structured(key, value)
    if structured is not None:
        return structured
    found = []
    if "://" in value:
        parts = urlsplit(value)
        if parts.password and not is_obvious_non_secret("password", unquote(parts.password)):
            found.append((":password", unquote(parts.password)))
    if WHITESPACE.search(value):
        return found + [("[piece]", piece) for piece in value.split() if looks_random(piece)]
    if not is_obvious_non_secret(key, value):
        found.append(("", value))
    return found


def components(key, value):
    found = []
    for suffix, part in _leaf_components(key, value):
        found.append((suffix, part))
        if PEM_SUFFIX not in suffix:
            found.append((suffix + " (base64)", base64.b64encode(part.encode()).decode()))
    seen, unique = set(), []
    for suffix, part in found:
        if part not in seen and len(part) >= MIN_LENGTH:
            seen.add(part)
            unique.append((suffix, part))
    return unique


def digest(salt, value):
    return hmac.digest(salt, value.encode(), hashlib.sha256)[:DIGEST_BYTES].hex()


def _now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def build_document(records, previous=None, now=None):
    now = now or _now()
    salt_hex = previous["salt"] if previous else secrets.token_hex(32)
    salt = bytes.fromhex(salt_hex)
    entries = {}
    for record in records:
        key = digest(salt, record.value)
        entry = entries.setdefault(
            key, {"digest": key, "length": len(record.value), "labels": [], "sources": set(), "live": False}
        )
        entry["labels"].append((not record.live, record.label))
        entry["sources"].update(record.sources)
        entry["live"] = entry["live"] or record.live
    finished = []
    for entry in entries.values():
        entry["label"] = sorted(entry.pop("labels"))[0][1]
        entry["sources"] = sorted(entry["sources"])
        entry["last_seen"] = now
        finished.append(entry)
    for old in (previous or {}).get("entries", []):
        if old["digest"] not in entries:
            finished.append(dict(old, live=False))
    finished.sort(key=lambda e: (e["label"], e["digest"]))
    return {
        "version": FORMAT_VERSION,
        "algorithm": ALGORITHM,
        "digest_bytes": DIGEST_BYTES,
        "salt": salt_hex,
        "generated_at": now,
        "lengths": sorted({e["length"] for e in finished}),
        "entries": finished,
    }


def write_document(document, path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    handle, temp = tempfile.mkstemp(dir=str(path.parent), prefix=".fingerprints-")
    try:
        os.fchmod(handle, 0o600)
        with os.fdopen(handle, "w") as out:
            json.dump(document, out, indent=1, sort_keys=True)
            out.write("\n")
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)
    os.chmod(path, 0o600)
    return path
