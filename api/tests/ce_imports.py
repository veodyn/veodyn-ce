import ast
from pathlib import Path

import veodyn_api

PACKAGE = Path(veodyn_api.__file__).parent
TESTS = Path(__file__).parent
ROOT = "veodyn_api"


def ce_python_files() -> list[Path]:
    return sorted(PACKAGE.rglob("*.py"))


def ce_test_files() -> list[Path]:
    return sorted(TESTS.rglob("*.py"))


def module_name(path: Path) -> str:
    parts = list(path.relative_to(PACKAGE).with_suffix("").parts)
    if parts and parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join([ROOT, *parts])


def module_file(module: str) -> Path | None:
    if module != ROOT and not module.startswith(f"{ROOT}."):
        return None
    relative = module.removeprefix(f"{ROOT}.").replace(".", "/")
    for candidate in (PACKAGE / f"{relative}.py", PACKAGE / relative / "__init__.py"):
        if candidate.exists():
            return candidate
    return None


def imported_module_names(tree: ast.AST) -> set[str]:
    named: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            named.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module is not None:
            named.add(node.module)
            named.update(f"{node.module}.{alias.name}" for alias in node.names)
    return named


def imports_of(path: Path) -> set[str]:
    return imported_module_names(ast.parse(path.read_text()))


def resolved_imports(path: Path) -> set[str]:
    resolved: set[str] = set()
    for name in imports_of(path):
        if name != ROOT and not name.startswith(f"{ROOT}."):
            continue
        resolved.add(name)
        candidate: str = name
        while candidate and module_file(candidate) is None:
            candidate = candidate.rpartition(".")[0]
        if candidate:
            resolved.add(candidate)
    return resolved


def reachable_from(module: str) -> set[str]:
    seen: set[str] = set()
    pending = [module]
    while pending:
        current = pending.pop()
        if current in seen:
            continue
        seen.add(current)
        found = module_file(current)
        if found is not None:
            pending.extend(resolved_imports(found))
    return seen
