import importlib.util
import subprocess
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent


def load_script(name, filename, directory=SCRIPTS):
    spec = importlib.util.spec_from_file_location(name, directory / filename)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


derive = load_script("known_values_derive", "known_values_derive.py")


def fingerprint_file(directory, labelled_values):
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    records = [derive.Record(label, value, (f"test:{label}",), True) for label, value in labelled_values]
    path = directory / "fingerprints.json"
    derive.write_document(derive.build_document(records), path)
    return path


def git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=True).stdout


def git_repo(path, files):
    path = Path(path)
    path.mkdir(parents=True)
    git(path, "init", "-q", "-b", "main")
    for rel, text in files.items():
        target = path / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text)
        git(path, "add", rel)
    git(path, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "fixture")
    return path
