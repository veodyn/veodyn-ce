from pathlib import Path

EXCLUDE_DIR_NAMES = {"node_modules", ".git", "__pycache__", ".superpowers", ".claude"}

LOCKFILE_NAMES = {
    "poetry.lock",
    "yarn.lock",
    "package-lock.json",
    "pnpm-lock.yaml",
    "Cargo.lock",
    "Gemfile.lock",
    "composer.lock",
}

TEXT_EXTENSIONS = {
    ".py",
    ".md",
    ".mdx",
    ".txt",
    ".yml",
    ".yaml",
    ".json",
    ".toml",
    ".cfg",
    ".ini",
    ".sh",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".less",
    ".css",
    ".sql",
    ".rst",
    ".conf",
    ".html",
}


def _is_text_by_filename(name):
    if name.startswith(".env") and name.endswith(".example"):
        return True
    return False


def _is_untracked_dotenv(name):
    return name.startswith(".env") and not name.endswith(".example")


def _looks_binary(full_path):
    try:
        with open(full_path, "rb") as fh:
            chunk = fh.read(8192)
    except OSError:
        return True
    if b"\x00" in chunk:
        return True
    try:
        chunk.decode("utf-8")
    except UnicodeDecodeError:
        return True
    return False


def read_text_if_plausibly_text(full_path):
    if _looks_binary(full_path):
        return None
    try:
        with open(full_path, "r", encoding="utf-8") as fh:
            return fh.read()
    except (UnicodeDecodeError, OSError):
        return None


def is_excluded(rel_path, self_paths):
    if rel_path.endswith(self_paths):
        return True
    parts = set(Path(rel_path).parts)
    if parts & EXCLUDE_DIR_NAMES:
        return True
    if Path(rel_path).name in LOCKFILE_NAMES:
        return True
    if _is_untracked_dotenv(Path(rel_path).name):
        return True
    suffix = Path(rel_path).suffix
    if suffix and suffix not in TEXT_EXTENSIONS and not _is_text_by_filename(Path(rel_path).name):
        return True
    return False
