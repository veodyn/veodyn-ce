from veodyn_api.services.published_feed_binding_checks import check_column_map

COLUMNS = ("bus", "lat", "lon", "trip", "ts")

STATION_MAP = {
    "station_id": "sid",
    "name": "label",
    "lat": "lat",
    "lon": "lon",
    "num_vehicles_available": "bikes",
    "is_installed": "inst",
    "is_renting": "rent",
    "is_returning": "ret",
    "last_reported": "seen",
}
STATION_COLUMNS = ("sid", "label", "lat", "lon", "bikes", "inst", "rent", "ret", "seen", "cap")

VEHICLE_MAP = {
    "vehicle_id": "vid",
    "lat": "y",
    "lon": "x",
    "is_reserved": "res",
    "is_disabled": "dis",
    "last_reported": "seen",
}
VEHICLE_COLUMNS = ("vid", "y", "x", "res", "dis", "seen", "range", "kind")


def test_a_complete_map_over_known_columns_is_ok():
    check = check_column_map(
        "gtfs-rt",
        "vehicle_positions",
        {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"},
        COLUMNS,
    )

    assert check.state == "ok"
    assert check.problems == ()


def test_a_missing_required_field_is_invalid():
    check = check_column_map("gtfs-rt", "vehicle_positions", {"vehicle_id": "bus"}, COLUMNS)

    assert check.state == "invalid"
    assert any("latitude" in problem for problem in check.problems)
    assert any("longitude" in problem for problem in check.problems)


def test_a_column_the_query_does_not_return_is_invalid():
    check = check_column_map(
        "gtfs-rt",
        "vehicle_positions",
        {"vehicle_id": "bus", "latitude": "lat", "longitude": "nope"},
        COLUMNS,
    )

    assert check.state == "invalid"
    assert any("nope" in problem for problem in check.problems)


def test_an_unknown_entity_is_invalid():
    check = check_column_map("gtfs-rt", "trip_updates", {"vehicle_id": "bus"}, COLUMNS)

    assert check.state == "invalid"
    assert any("trip_updates" in problem for problem in check.problems)


def test_no_known_columns_means_unvalidated_not_invalid():
    check = check_column_map(
        "gtfs-rt",
        "vehicle_positions",
        {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon"},
        (),
    )

    assert check.state == "unvalidated"
    assert check.problems == ()


def test_a_structurally_broken_map_is_invalid_even_with_no_columns():
    check = check_column_map("gtfs-rt", "vehicle_positions", {"vehicle_id": "bus"}, ())

    assert check.state == "invalid"


def test_an_optional_field_the_serializer_writes_is_ok():
    check = check_column_map(
        "gtfs-rt",
        "vehicle_positions",
        {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon", "trip_id": "trip", "timestamp": "ts"},
        COLUMNS,
    )

    assert check.state == "ok"
    assert check.problems == ()


def test_a_field_the_serializer_does_not_write_is_invalid():
    check = check_column_map(
        "gtfs-rt",
        "vehicle_positions",
        {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon", "timestamps": "ts"},
        COLUMNS,
    )

    assert check.state == "invalid"
    assert any("timestamps" in problem for problem in check.problems)


def test_an_unknown_field_is_invalid_even_with_no_columns():
    check = check_column_map(
        "gtfs-rt",
        "vehicle_positions",
        {"vehicle_id": "bus", "latitude": "lat", "longitude": "lon", "timestamps": "ts"},
        (),
    )

    assert check.state == "invalid"
    assert any("timestamps" in problem for problem in check.problems)


def test_both_structural_problems_are_reported_together():
    check = check_column_map("gtfs-rt", "vehicle_positions", {"vehicle_id": "bus", "timestamps": "ts"}, COLUMNS)

    assert check.state == "invalid"
    assert any("latitude" in problem for problem in check.problems)
    assert any("longitude" in problem for problem in check.problems)
    assert any("timestamps" in problem for problem in check.problems)


def test_a_complete_station_map_is_ok():
    check = check_column_map("gbfs", "stations", STATION_MAP, STATION_COLUMNS)

    assert check.state == "ok"
    assert check.problems == ()


def test_an_optional_station_field_is_ok():
    check = check_column_map("gbfs", "stations", {**STATION_MAP, "capacity": "cap"}, STATION_COLUMNS)

    assert check.state == "ok"


def test_a_missing_station_field_is_invalid():
    check = check_column_map(
        "gbfs", "stations", {key: value for key, value in STATION_MAP.items() if key != "lat"}, STATION_COLUMNS
    )

    assert check.state == "invalid"
    assert any("lat" in problem for problem in check.problems)


def test_a_field_the_gbfs_serializer_does_not_write_is_invalid():
    check = check_column_map("gbfs", "stations", {**STATION_MAP, "num_bikes_available": "bikes"}, STATION_COLUMNS)

    assert check.state == "invalid"
    assert any("num_bikes_available" in problem for problem in check.problems)


def test_a_complete_vehicle_map_is_ok():
    check = check_column_map("gbfs", "vehicles", VEHICLE_MAP, VEHICLE_COLUMNS)

    assert check.state == "ok"
    assert check.problems == ()


def test_the_two_gbfs_shapes_do_not_share_a_vocabulary():
    crossed = check_column_map("gbfs", "vehicles", STATION_MAP, STATION_COLUMNS)

    assert crossed.state == "invalid"
    assert any("station_id" in problem for problem in crossed.problems)

    typed = check_column_map("gbfs", "vehicles", {**VEHICLE_MAP, "vehicle_type_id": "kind"}, VEHICLE_COLUMNS)

    assert typed.state == "invalid"
    assert any("vehicle_type_id" in problem for problem in typed.problems)


def test_an_entity_from_the_other_standard_is_invalid():
    check = check_column_map("gbfs", "vehicle_positions", {"vehicle_id": "bus"}, COLUMNS)

    assert check.state == "invalid"
    assert any("stations" in problem for problem in check.problems)

    other_way = check_column_map("gtfs-rt", "stations", STATION_MAP, STATION_COLUMNS)

    assert other_way.state == "invalid"
    assert any("vehicle_positions" in problem for problem in other_way.problems)


def test_a_standard_with_no_vocabulary_is_invalid_not_a_crash():
    check = check_column_map("gtfs-static", "shapes", {"shape_id": "sid"}, ())

    assert check.state == "invalid"
    assert any("gtfs-static" in problem for problem in check.problems)
