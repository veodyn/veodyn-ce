DIVERGENT_PATHS = (
    (
        ".gitlab-ci.yml",
        "The deploy pipeline includes the assemble and deploy jobs and carries a `default:` "
        "block with a docker-in-docker service for the image builds. The community pipeline "
        "has neither, because the jobs needing them are deploy-only by policy.",
    ),
    (
        "ci/veodyn-de-test.yaml",
        "Declares `services: []` to keep the deploy pipeline's default docker-in-docker "
        "service off a job that has no use for a privileged daemon. The override is a no-op "
        "where there is no such block, so the community copy does not carry it.",
    ),
    (
        "ci/helm-render-test.yaml",
        "The same `services: []` override, for the same reason as ci/veodyn-de-test.yaml.",
    ),
    (
        "scripts/scan_secrets_extra_allowlist.py",
        "Excuses three PostHog project keys by exact path under helm/envs/, a directory that "
        "is forbidden here and therefore absent there. Those entries cannot exist in the "
        "community copy, because the files they name cannot.",
    ),
    (
        "CLAUDE.md",
        "Describes the repository the reader is standing in. The deploy copy documents the "
        "two-repository split, the release path and the deploy-only trees; the community "
        "copy describes a tree that has none of them.",
    ),
    (
        ".gitignore",
        "The community copy ignores docs/superpowers/, which this tree tracks: 118 files that "
        "are the internal design record and belong here. Carrying that entry back would refuse "
        "`git add` for every new spec written in this repository, and the two copies therefore "
        "state opposite and correct things about the tree each one sits in.",
    ),
    (
        "scripts/public_tree_forbidden_private.py",
        "Deploy-only paths whose names alone would describe deployment-side tooling. "
        "public_tree_forbidden_paths.py loads them into FORBIDDEN_PATHS and enforces them like "
        "its own entries. The deploy copy lists them; the community tree has no such paths, so "
        "its copy is empty.",
    ),
)

COMMUNITY_ONLY_PATHS = (
    (
        ".github/workflows/docs-check.yml",
        "GitHub Actions, and the community repository is the only one of the two hosted on "
        "GitHub. This repository's pipeline runs on GitLab, where the file would never fire.",
    ),
)
