KNOWN_EXCEPTIONS = (
    {
        "path": "node/.ci/compose.ci.yaml",
        "reason": "CI-only Postgres password and Redash cookie secret for the ephemeral test compose stack, "
        "not used outside CI",
        "removed_by": "not removed: this file is the fork's own backend test harness, kept and run by "
        "ci/redash-test.yaml, not part of the client toolchain. Its two literals are rotated only if "
        "this compose stack is ever reused outside CI.",
        "suppressed_positions": (
            (14, "password-shaped: assignment for key 'POSTGRES_PASSWORD', 32 chars"),
            (15, "password-shaped: connection URI password (user 'postgres'), 32 chars"),
            (16, "password-shaped: assignment for key 'REDASH_COOKIE_SECRET', 32 chars"),
        ),
    },
)


def known_exception_for(rel_path):
    for exception in KNOWN_EXCEPTIONS:
        if rel_path == exception["path"]:
            return exception
    return None
