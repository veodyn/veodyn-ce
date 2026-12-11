import hashlib
import importlib.util
import json
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

MESSAGE = "<commit message>"
COMMIT_HEADER = re.compile(rb"^commit ([0-9a-f]{40})\b")
NEW_FILE_HEADER = re.compile(rb"^\+\+\+ (?:b/)?(.*?)\s*$")
HUNK_HEADER = re.compile(rb"^@@+ (?:-\d+(?:,\d+)? )+\+(\d+)(?:,\d+)? @@")
DIFF_HEADER = b"diff --git "
RUN = re.compile(rb"\S+")
LONG_RUN = 1 << 16
WINDOW = 1 << 15
CACHE_VERSION = 1


def scan_git_log(matcher, lines):
    commit, path, new_line, message_line = None, None, 0, 0
    in_message, in_hunk = False, False
    for raw in lines:
        line = raw.rstrip(b"\r\n")
        header = COMMIT_HEADER.match(line)
        if header:
            commit, path, in_message, in_hunk, message_line = header.group(1).decode(), None, True, False, 0
            continue
        if line.startswith(DIFF_HEADER):
            in_message, in_hunk, path = False, False, None
            continue
        if in_message:
            if line.startswith(b"    "):
                message_line += 1
                for label in matcher.labels_in_line(line[4:]):
                    yield commit, MESSAGE, message_line, label
            continue
        if not in_hunk:
            new_file = NEW_FILE_HEADER.match(line)
            if new_file:
                path = new_file.group(1).decode(errors="replace")
                continue
        hunk = HUNK_HEADER.match(line)
        if hunk:
            new_line, in_hunk = int(hunk.group(1)), True
            continue
        if not in_hunk or path is None:
            continue
        if line.startswith(b"+"):
            for label in matcher.labels_in_line(line[1:]):
                yield commit, path, new_line, label
            new_line += 1
        elif line.startswith(b" "):
            new_line += 1


def _git(repo, *args, stdin=None):
    return subprocess.run(
        ["git", "-C", str(repo), *args], input=stdin, capture_output=True, check=True
    ).stdout


def read_blobs(repo, rev, paths):
    if not paths:
        return {}
    request = b"".join(f"{rev}:{path}\n".encode() for path in paths)
    out = _git(repo, "cat-file", "--batch", stdin=request)
    blobs, offset = {}, 0
    for path in paths:
        end = out.index(b"\n", offset)
        header = out[offset:end].split()
        offset = end + 1
        if len(header) < 3 or header[1] != b"blob":
            continue
        size = int(header[2])
        blobs[path] = out[offset : offset + size]
        offset += size + 1
    return blobs


def scan_paths_at(matcher, repo, rev, paths):
    findings = []
    for path, data in read_blobs(repo, rev, list(paths)).items():
        for number, label in matcher.scan_bytes(data):
            findings.append((rev, path, number, label))
    return findings


def tracked_files(root):
    out = _git(root, "ls-files", "-z")
    return [p.decode() for p in out.split(b"\0") if p]


def fingerprints_id(document):
    return hashlib.sha256(json.dumps(document, sort_keys=True).encode()).hexdigest()


def read_clean_digests(cache_path, fingerprints):
    path = Path(cache_path)
    if not path.is_file():
        return set()
    stored = json.loads(path.read_text())
    if stored.get("version") != CACHE_VERSION or stored.get("fingerprints") != fingerprints:
        return set()
    return set(stored["clean"])


def write_clean_digests(cache_path, fingerprints, digests):
    document = {"version": CACHE_VERSION, "fingerprints": fingerprints, "clean": sorted(digests)}
    Path(cache_path).write_text(json.dumps(document))


def line_of(data, offset):
    return data.count(b"\n", 0, offset) + 1


def work_units(index, data):
    if b"\0" in data[:8192]:
        return []
    long_runs = [match for match in RUN.finditer(data) if len(match.group()) > LONG_RUN]
    if not long_runs:
        return [(index, "bytes", data)]
    remainder = bytearray(data)
    units = []
    for match in long_runs:
        remainder[match.start() : match.end()] = b" " * (match.end() - match.start())
        run, number = match.group(), line_of(data, match.start())
        for first in range(0, len(run), WINDOW):
            units.append((index, "window", (number, run, first, first + WINDOW)))
    units.append((index, "bytes", bytes(remainder)))
    return units


def scan_unit(matcher, unit):
    index, kind, payload = unit
    if kind == "bytes":
        return index, matcher.scan_bytes(payload)
    number, run, first, last = payload
    return index, [(number, label) for label in matcher.labels_in_window(run, first, last)]


_worker_matcher = None


def _sibling(name):
    if name not in sys.modules:
        spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(f"{name}.py"))
        module = importlib.util.module_from_spec(spec)
        sys.modules[name] = module
        spec.loader.exec_module(module)
    return sys.modules[name]


def _start_worker(document):
    global _worker_matcher
    _worker_matcher = _sibling("known_values").Matcher(document)


def _scan_in_worker(unit):
    return scan_unit(_worker_matcher, unit)


def scan_units(matcher, units, jobs):
    if jobs <= 1 or len(units) < 2:
        return [scan_unit(matcher, unit) for unit in units]
    with ProcessPoolExecutor(max_workers=jobs, initializer=_start_worker, initargs=(matcher.document,)) as pool:
        return list(pool.map(_scan_in_worker, units, chunksize=4))


def scan_worktree(matcher, root, cache_path=None, jobs=1):
    root = Path(root)
    fingerprints = fingerprints_id(matcher.document)
    cached = read_clean_digests(cache_path, fingerprints) if cache_path else set()
    files, clean, units = [], set(), []
    for rel in tracked_files(root):
        target = root / rel
        if not target.is_file() or target.is_symlink():
            continue
        data = target.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest in cached:
            clean.add(digest)
            continue
        units.extend(work_units(len(files), data))
        files.append((rel, digest))
    found = [[] for _ in files]
    for index, hits in scan_units(matcher, units, jobs):
        found[index].extend(hits)
    findings = []
    for (rel, digest), hits in zip(files, found):
        if not hits:
            clean.add(digest)
        for number, label in sorted(dict.fromkeys(hits), key=lambda hit: hit[0]):
            findings.append((None, rel, number, label))
    if cache_path:
        write_clean_digests(cache_path, fingerprints, clean)
    return findings


def format_finding(commit, path, number, label):
    location = f"{path}:{number} {label}"
    return f"{commit} {location}" if commit else location
