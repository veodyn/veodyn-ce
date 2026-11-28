from tests.query_runner.credential_scan import (
    CREDENTIAL_SHAPED,
    password_shaped_offenders_in_text,
)


def test_password_shaped_assignment_is_flagged_where_credential_shaped_misses_it():
    fake_password = "NotHexOrBase64Shaped"
    text = f'postgresPassword: "{fake_password}"\n'
    assert not CREDENTIAL_SHAPED.findall(text), (
        "test fixture is invalid: the fixture value must NOT match CREDENTIAL_SHAPED, "
        "or this test would not be proving what it claims to"
    )
    offenders = password_shaped_offenders_in_text("helm/depends/vars/example-values.yml", text)
    assert offenders, "a password-shaped assignment must be flagged even when value-shape misses it"
    assert fake_password not in offenders[0], "the offender message must never carry the matched value"


def test_password_shaped_detector_does_not_fire_on_indirection_empty_or_placeholder():
    text = (
        'REDASH_HISTORICAL_CLICKHOUSE_PASSWORD: "secret:REDASH_HISTORICAL_CLICKHOUSE_PASSWORD"\n'
        'API_TOKEN: ""\n'
        'SECRET_KEY: "CHANGE_ME"\n'
    )
    offenders = password_shaped_offenders_in_text("helm/depends/vars/example-values.yml", text)
    assert offenders == [], offenders


def test_password_shaped_detector_skips_keys_that_address_a_secret():
    text = (
        'existingSecret: "veodyn-de-secret"\n'
        'existingSecretKey: "admin-password"\n'
        'SharedSecretName: "veodyn-de-secret"\n'
        'onePasswordItemPath: "vaults/k8s/items/prod-veodyn-de"\n'
    )
    offenders = password_shaped_offenders_in_text("helm/envs/values-prod.yaml", text)
    assert offenders == [], offenders


def test_addressing_exemption_is_exact_and_does_not_excuse_lookalike_keys():
    fake_credential = "NotHexOrBase64ShapedEither"
    text = f'SECRET_PATH: "{fake_credential}"\nonePasswordItemSecret: "{fake_credential}"\n'
    assert not CREDENTIAL_SHAPED.findall(text), (
        "test fixture is invalid: a value-shaped fixture in a tracked file trips the "
        "repository-wide scan, and this test does not need one"
    )
    offenders = password_shaped_offenders_in_text("helm/envs/values-prod.yaml", text)
    assert len(offenders) == 2, offenders
    for offender in offenders:
        assert fake_credential not in offender, "the offender message must never carry the matched value"


def test_a_workflow_oidc_permission_is_a_scope_not_a_credential():
    workflow = "permissions:\n  contents: read\n  id-token: write\n"
    assert password_shaped_offenders_in_text(".github/workflows/viz-publish.yml", workflow) == []

    fake_credential = "NotHexOrBase64ShapedEither"
    lookalikes = f'ID_TOKEN: "{fake_credential}"\nid-token-value: "{fake_credential}"\n'
    assert len(password_shaped_offenders_in_text(".github/workflows/viz-publish.yml", lookalikes)) == 2
