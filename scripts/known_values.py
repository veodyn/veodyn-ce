import base64
import binascii
import gzip
import hashlib
import hmac
import json
import os
import re
from pathlib import Path

ENV_VAR = "VEODYN_CREDENTIAL_FINGERPRINTS"
DEFAULT_PATH = Path.home() / ".config" / "veodyn" / "credential-fingerprints.json"
SUPPORTED_ALGORITHM = "hmac-sha256"
BINARY_SNIFF_BYTES = 8192
FULL_DIGEST_BYTES = 32
RUN = re.compile(rb"\S+")


class FingerprintsUnavailable(Exception):
    pass


def resolve_path(explicit=None):
    if explicit:
        return Path(explicit).expanduser()
    from_env = os.environ.get(ENV_VAR)
    return Path(from_env).expanduser() if from_env else DEFAULT_PATH


def decode_document(raw):
    text = raw.strip()
    if not text.startswith(b"{"):
        try:
            text = gzip.decompress(base64.b64decode(text, validate=True))
        except (binascii.Error, OSError, EOFError, ValueError) as error:
            raise FingerprintsUnavailable(f"not JSON and not base64 gzip JSON: {error}") from None
    try:
        return json.loads(text)
    except ValueError as error:
        raise FingerprintsUnavailable(f"unreadable JSON: {error}") from None


def load(path):
    path = Path(path)
    try:
        raw = path.read_bytes()
    except OSError as error:
        raise FingerprintsUnavailable(f"{path}: {error.strerror}") from None
    document = decode_document(raw)
    if document.get("algorithm") != SUPPORTED_ALGORITHM:
        raise FingerprintsUnavailable(f"{path}: unsupported algorithm {document.get('algorithm')!r}")
    if not document.get("entries"):
        raise FingerprintsUnavailable(f"{path}: holds no fingerprints")
    return document


def is_binary(data):
    return b"\0" in data[:BINARY_SNIFF_BYTES]


class Matcher:
    def __init__(self, document):
        self.salt = bytes.fromhex(document["salt"])
        self.digest_bytes = int(document.get("digest_bytes", FULL_DIGEST_BYTES))
        self.by_length = {}
        for entry in document["entries"]:
            table = self.by_length.setdefault(int(entry["length"]), {})
            table[bytes.fromhex(entry["digest"])] = entry["label"]
        self.lengths = sorted(self.by_length)
        self.shortest = self.lengths[0]
        self.entries = document["entries"]
        self.document = document
        self._memo = {}

    def labels_in_window(self, run, first, last):
        found = []
        size = len(run)
        salt, width = self.salt, self.digest_bytes
        for length in self.lengths:
            if length > size:
                break
            table = self.by_length[length]
            for start in range(first, min(last, size - length + 1)):
                label = table.get(hmac.digest(salt, run[start : start + length], hashlib.sha256)[:width])
                if label is not None and label not in found:
                    found.append(label)
        return found

    def labels_in_run(self, run):
        known = self._memo.get(run)
        if known is None:
            known = tuple(self.labels_in_window(run, 0, len(run)))
            self._memo[run] = known
        return known

    def labels_in_line(self, line):
        found = []
        for match in RUN.finditer(line):
            run = match.group()
            if len(run) < self.shortest:
                continue
            for label in self.labels_in_run(run):
                if label not in found:
                    found.append(label)
        return found

    def scan_bytes(self, data):
        if is_binary(data):
            return []
        findings = []
        for number, line in enumerate(data.split(b"\n"), 1):
            for label in self.labels_in_line(line):
                findings.append((number, label))
        return findings
