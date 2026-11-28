import re
import subprocess
from pathlib import Path

MESSAGE = "<commit message>"
COMMIT_HEADER = re.compile(rb"^commit ([0-9a-f]{40})\b")
NEW_FILE_HEADER = re.compile(rb"^\+\+\+ (?:b/)?(.*?)\s*$")
HUNK_HEADER = re.compile(rb"^@@+ (?:-\d+(?:,\d+)? )+\+(\d+)(?:,\d+)? @@")
DIFF_HEADER = b"diff --git "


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


def scan_worktree(matcher, root):
    root = Path(root)
    findings = []
    for rel in tracked_files(root):
        target = root / rel
        if not target.is_file() or target.is_symlink():
            continue
        for number, label in matcher.scan_bytes(target.read_bytes()):
            findings.append((None, rel, number, label))
    return findings


def format_finding(commit, path, number, label):
    location = f"{path}:{number} {label}"
    return f"{commit} {location}" if commit else location
