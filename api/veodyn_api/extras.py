import importlib

BUILTIN_MODULE = "veodyn_api.routers"
"""Importing this is what registers everything built in.

Each built-in router module calls `register_*` at import time. The worker needs
it too: jobs register the same way, and it starts fine with an empty registry.
"""


def load_extra_modules(env_value: str) -> list[str]:
    imported = []
    for name in (candidate.strip() for candidate in env_value.split(",")):
        if not name:
            continue
        importlib.import_module(name)
        imported.append(name)
    return imported


def load_registrations(extra_modules: str) -> list[str]:
    importlib.import_module(BUILTIN_MODULE)
    return load_extra_modules(extra_modules)
