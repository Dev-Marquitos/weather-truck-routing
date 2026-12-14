"""Reading the answers of OSRM and choosing three different routes."""

import pytest
import requests

from trips.services import alternatives, osrm
from trips.services.alternatives import (
    ACCEPTABLE,
    GOOD,
    find_routes,
    new_road,
    pick_different,
    road_in_common,
)
from trips.services.errors import NoRouteFound, ServiceUnavailable
from trips.services.geo import METERS_PER_MILE, encode_polyline
from trips.services.osrm import Stop, fetch_routes, parse_route, road_name
from trips.services.planner import route_names

from .conftest import make_route

WEST, EAST = (40.0, -100.0), (40.0, -90.0)
STRAIGHT = make_route([WEST, EAST])
NORTH = make_route([WEST, (41.5, -95.0), EAST])
SOUTH = make_route([WEST, (38.5, -95.0), EAST])


def osrm_route(miles=(1.0, 1.0), seconds=(60.0, 120.0), refs=("I 80", "US 6"), total_s=200.0) -> dict:
    meters = [value * METERS_PER_MILE for value in miles]
    return {
        "distance": sum(meters),
        "duration": total_s,
        "geometry": encode_polyline([(40.0, -90.0), (40.0, -90.1), (40.0, -90.2)], precision=6),
        "legs": [
            {
                "annotation": {"distance": meters, "duration": list(seconds)},
                "steps": [{"ref": ref, "distance": m} for ref, m in zip(refs, meters, strict=True)],
            }
        ],
    }


def test_parse_keeps_the_miles_and_hours_of_each_point():
    route = parse_route(osrm_route())
    assert route.points == [(40.0, -90.0), (40.0, -90.1), (40.0, -90.2)]
    assert route.miles == pytest.approx([0, 1, 2])
    # The pieces add up to 180 s, but the total has 20 s more for the turns.
    assert route.hours == pytest.approx([0, 60 / 180 * 200 / 3600, 200 / 3600])
    assert route.roads == pytest.approx({"I-80": 1, "US-6": 1})


def test_position_and_time_between_two_points():
    route = parse_route(osrm_route())
    point, hours = route.at_mile(0.5)
    assert point == pytest.approx((40.0, -90.05))
    assert hours == pytest.approx(route.hours[1] / 2)
    assert route.at_mile(99) == (route.points[-1], route.duration_h)


def test_road_names():
    assert road_name({"ref": "I 80 Expr;US 6", "name": "Kennedy Expressway"}) == "I-80"
    assert road_name({"ref": "I 35W"}) == "I-35W"
    assert road_name({"name": "Florida's Turnpike"}) == "Florida's Turnpike"
    assert road_name({}) == "local roads"


class Reply:
    def __init__(self, body):
        self.body = body

    def json(self):
        return self.body


def test_uses_the_second_server_when_the_first_one_fails(monkeypatch, settings):
    settings.OSRM_SERVERS = ["https://first.test", "https://second.test"]
    asked = []

    def get(url, **kwargs):
        asked.append(url.split("/route")[0])
        if len(asked) == 1:
            raise requests.ConnectionError
        return Reply({"code": "Ok", "routes": [osrm_route()]})

    monkeypatch.setattr(osrm.session, "get", get)
    assert len(fetch_routes((Stop(WEST), Stop(EAST)))) == 1
    assert asked == ["https://first.test", "https://second.test"]


@pytest.mark.parametrize(
    ("body", "error"),
    [({"code": "NoRoute"}, NoRouteFound), ({"code": "TooBig"}, ServiceUnavailable)],
)
def test_route_errors(monkeypatch, body, error):
    monkeypatch.setattr(osrm.session, "get", lambda *args, **kwargs: Reply(body))
    with pytest.raises(error):
        fetch_routes((Stop(WEST), Stop(EAST)))


def test_road_in_common():
    assert road_in_common(STRAIGHT, STRAIGHT) == 1
    assert road_in_common(STRAIGHT, NORTH) < 0.2


def test_picks_the_fastest_and_the_most_different_routes():
    almost_straight = make_route([WEST, (40.0, -95.0), EAST], mph=49)
    chosen = pick_different([NORTH, almost_straight, STRAIGHT, SOUTH], *GOOD)
    assert chosen[0] is STRAIGHT
    assert set(chosen) == {STRAIGHT, NORTH, SOUTH}


def test_drops_routes_that_take_too_long():
    slow = make_route([WEST, (41.5, -95.0), EAST], mph=33)  # About 1.6 times the fastest
    assert pick_different([STRAIGHT, slow], *GOOD) == [STRAIGHT]
    assert len(pick_different([STRAIGHT, slow], *ACCEPTABLE)) == 2


def test_the_new_road_is_the_middle_of_the_detour():
    stop = new_road(NORTH, [STRAIGHT])
    assert stop.point[0] > 40.5
    assert 0 <= stop.bearing < 360


def test_a_road_used_to_go_out_and_back_is_not_a_new_road():
    out_and_back = make_route([WEST, (40.0, -95.0), (40.6, -95.0), (40.0, -95.0), EAST])
    assert new_road(out_and_back, [STRAIGHT]) is None


def test_finds_three_routes_when_the_service_gives_only_one(monkeypatch):
    """The detour to the north goes through the north, and the same for the south."""

    def fetch(stops, alternatives=0):
        if len(stops) == 2:
            return [STRAIGHT]
        return [NORTH if stops[1].point[0] > 40 else SOUTH]

    monkeypatch.setattr(alternatives, "fetch_routes", fetch)
    assert set(find_routes(WEST, EAST)) == {STRAIGHT, NORTH, SOUTH}


def test_a_failed_detour_does_not_break_the_trip(monkeypatch):
    def fetch(stops, alternatives=0):
        if len(stops) == 2:
            return [STRAIGHT]
        raise ServiceUnavailable("routing")

    monkeypatch.setattr(alternatives, "fetch_routes", fetch)
    assert find_routes(WEST, EAST) == [STRAIGHT]


def test_route_names_show_the_main_highways_in_travel_order():
    first = make_route([WEST, EAST], roads={"local roads": 2, "I-88": 120, "I-80": 300, "I-76": 100})
    second = make_route([WEST, EAST], roads={"US-34": 40, "I-88": 110, "I-80": 290, "I-76": 90})
    assert route_names([first, second]) == ["I-88, I-80, I-76", "US-34, I-88, I-80, I-76"]
