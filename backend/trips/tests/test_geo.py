import pytest

from trips.services.corridor import BESIDE_ROUTES, MAX_ON_ROUTES, places_beside, snap_to_grid
from trips.services.geo import bearing_deg, decode_polyline, distance_mi, encode_polyline, move, simplify

from .conftest import make_route

CHICAGO, DENVER = (41.8781, -87.6298), (39.7392, -104.9903)
NEW_YORK, LOS_ANGELES = (40.7128, -74.0060), (34.0522, -118.2437)


def test_distance():
    assert distance_mi(CHICAGO, DENVER) == pytest.approx(917, abs=2)


def test_move_is_the_opposite_of_distance_and_bearing():
    moved = move(CHICAGO, bearing_deg(CHICAGO, DENVER), distance_mi(CHICAGO, DENVER))
    assert moved == pytest.approx(DENVER, abs=1e-6)


def test_polyline_example_from_google():
    points = [(38.5, -120.2), (40.7, -120.95), (43.252, -126.453)]
    assert encode_polyline(points) == "_p~iF~ps|U_ulLnnqC_mqNvxq`@"
    assert decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@", precision=5) == points


def test_simplify_keeps_the_corners_and_drops_the_rest():
    corner = [(40.0, -90.0), (40.0, -89.5), (40.0001, -89.2), (40.0, -89.0), (41.0, -89.0)]
    assert simplify(corner, tolerance_mi=0.05) == [corner[0], corner[3], corner[4]]


def test_close_checkpoints_of_a_short_trip_keep_their_own_forecast():
    points = [(40.0, -90 + i * 0.2) for i in range(50)]
    assert len(set(snap_to_grid(points).values())) == 50


def test_a_coast_to_coast_trip_stays_below_the_free_limit():
    coast_to_coast = [
        make_route([NEW_YORK, (45.0, -95.0), LOS_ANGELES]),
        make_route([NEW_YORK, LOS_ANGELES]),
        make_route([NEW_YORK, (33.0, -95.0), LOS_ANGELES]),
    ]
    checkpoints = [route.at_mile(mile)[0] for route in coast_to_coast for mile in range(0, 2500, 10)]
    on_routes = set(snap_to_grid(checkpoints).values())
    beside = places_beside(coast_to_coast, width_mi=120)
    assert len(on_routes) <= MAX_ON_ROUTES
    assert BESIDE_ROUTES / 2 <= len(beside) <= BESIDE_ROUTES * 2
    assert len(on_routes) + len(beside) < 600


def test_places_beside_the_route_are_inside_the_corridor():
    route = make_route([CHICAGO, DENVER])
    samples = [route.at_mile(mile)[0] for mile in range(0, 920, 5)]
    for place in places_beside([route], width_mi=45):
        assert min(distance_mi(place, sample) for sample in samples) <= 45 + 3
