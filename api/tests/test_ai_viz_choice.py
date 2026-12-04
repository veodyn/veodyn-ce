import logging

import pytest

from veodyn_api.schemas.public_viz_options import PUBLIC_VIZ_OPTIONS
from veodyn_api.services.ai_viz_choice import _ALIASES, CHOICE_IDS, CHOICE_TYPE, VIZ_RULES, viz_choice


@pytest.mark.parametrize(
    ("said", "expected"),
    [
        ("chart-bar", "chart-bar"),
        ("table", "table"),
        ("bar", "chart-bar"),
        ("Bar Chart", "chart-bar"),
        ("chart_bar", "chart-bar"),
        ("  CHART-LINE  ", "chart-line"),
        ("time series", "chart-line"),
        ("big number", "counter"),
        ("heat map", "heatmap"),
        ("matrix", "heatmap"),
        ("scatterplot", "chart-scatter"),
    ],
)
def test_a_shape_the_model_names_in_its_own_words_still_resolves(said: str, expected: str) -> None:
    assert viz_choice(said) == expected


@pytest.mark.parametrize("said", ["chart-hologram", "sunburst", "", "   ", None, 7, {"id": "chart-bar"}])
def test_anything_that_is_not_a_shape_this_build_offers_becomes_the_table(said: object) -> None:
    assert viz_choice(said) == "table"


def test_an_unrecognized_shape_is_logged_so_the_clamp_is_visible(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING, logger="veodyn_api.services.ai_viz_choice"):
        viz_choice("chart-hologram")

    assert "chart-hologram" in caplog.text


def test_a_turn_that_named_no_shape_at_all_is_not_logged(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING, logger="veodyn_api.services.ai_viz_choice"):
        viz_choice(None)

    assert caplog.text == ""


def test_every_alias_lands_on_a_shape_this_build_offers() -> None:
    unknown = {target for target in _ALIASES.values() if target not in CHOICE_IDS}

    assert unknown == set()


def test_every_shape_this_build_offers_has_a_redash_type() -> None:
    assert set(CHOICE_TYPE) == set(CHOICE_IDS)


def test_every_redash_type_a_shape_maps_to_is_one_the_options_allowlist_knows() -> None:
    assert set(CHOICE_TYPE.values()) <= set(PUBLIC_VIZ_OPTIONS)


def test_the_guide_covers_every_shape_and_invents_none() -> None:
    documented = {choice for choice in CHOICE_IDS if f"`{choice}`" in VIZ_RULES}

    assert documented == set(CHOICE_IDS)


def test_a_shape_named_for_particular_columns_is_kept_to_results_that_have_them() -> None:
    assert "fits only a result that has" in VIZ_RULES
