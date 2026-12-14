"""The whole answer of the API, with invented roads and weather."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
import requests
from django.urls import reverse

from trips.services import places, planner
from trips.services.errors import ServiceBusy

from .conftest import make_forecast, make_route

WEST, EAST = (40.0, -100.0), (40.0, -95.0)
CENTRAL = ZoneInfo("America/Chicago")


@pytest.fixture
def calm_and_windy(monkeypatch):
    """The fastest route is straight. There is a storm with 40 mph of wind in the middle of it."""
    straight = make_route([WEST, EAST], roads={"I-80": 264})
    north = make_route([WEST, (41.5, -97.5), EAST], roads={"US-20": 330})
    monkeypatch.setattr(planner, "find_routes", lambda origin, destination: [straight, north])
    midnight = datetime.now(CENTRAL).replace(hour=0, minute=0, second=0, microsecond=0)

    def fetch(points, until):
        return {
            (lat, lon): make_forecast(
                start=int(midnight.timestamp()),
                wind=40.0 if lat < 40.3 and -98 < lon < -97 else 5.0,
                timezone="America/Chicago",
            )
            for lat, lon in points
        }

    monkeypatch.setattr(planner, "fetch_forecasts", fetch)


def ask(client, **changes):
    tomorrow = datetime.now() + timedelta(days=1)
    params = {
        "origin": "40.0,-100.0",
        "destination": "40.0,-95.0",
        "departure": tomorrow.strftime("%Y-%m-%dT08:00"),
        "load": 20_000,
        "interval": 25,
    }
    return client.get(reverse("plan"), {**params, **changes})


def test_recommends_the_calm_route(client, calm_and_windy):
    reply = ask(client)
    assert reply.status_code == 200
    assert "max-age" in reply["Cache-Control"]
    plan = reply.json()
    calm, windy = plan["routes"]
    assert calm["name"] == "US-20"
    assert calm["miles_by_risk"][1:] == [0, 0, 0, 0]
    assert windy["miles_by_risk"][2] == 50
    assert plan["headline"] == "Take route 1: US-20"
    assert "Route 2 has 50 High miles" in plan["reasons"][0]


def test_checkpoints_have_the_weather_at_the_arrival_time(client, calm_and_windy):
    plan = ask(client).json()
    windy = plan["routes"][1]
    assert datetime.fromtimestamp(plan["departure"], CENTRAL).hour == 8
    for checkpoint in windy["checkpoints"]:
        assert checkpoint["eta"] == pytest.approx(plan["departure"] + checkpoint["mile"] / 50 * 3600, abs=10)
        assert checkpoint["wind_mph"] == (40 if -98 < checkpoint["lon"] < -97 else 5)
    assert windy["arrival"] == pytest.approx(windy["checkpoints"][-1]["eta"], abs=1)


def test_a_very_heavy_load_makes_the_same_wind_severe(client, calm_and_windy):
    windy = ask(client, load=45_000).json()["routes"][1]
    assert windy["miles_by_risk"][2:4] == [0, 50]
    assert any(checkpoint["load_rule"] for checkpoint in windy["checkpoints"])


def test_the_map_paints_each_piece_of_road_with_its_risk(client, calm_and_windy):
    windy = ask(client).json()["routes"][1]
    assert [segment["risk"] for segment in windy["segments"]] == [0, 2, 0]


def test_the_heat_map_has_every_hour_of_the_slider(client, calm_and_windy):
    heatmap = ask(client).json()["heatmap"]
    for name in ("wind", "rain", "snow"):
        assert len(heatmap[name]) == len(heatmap["places"])
        assert {len(hours) for hours in heatmap[name]} == {49}


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("origin", "Chicago"),
        ("origin", "40.0"),
        ("origin", "95,-100"),
        ("destination", "40.0,-100.001"),  # Too close
        ("destination", "-30.0,20.0"),  # Too far
        ("departure", "tomorrow"),
        ("departure", "2050-01-01T08:00"),
        ("load", -1),
        ("load", 80_001),
        ("interval", 30),
    ],
)
def test_wrong_values_are_explained(client, calm_and_windy, field, value):
    reply = ask(client, **{field: value})
    assert reply.status_code == 400
    assert list(reply.json()) == [field]
    assert "Cache-Control" not in reply


def test_a_departure_in_the_past_is_explained(client, calm_and_windy):
    reply = ask(client, departure="2020-01-01T08:00")
    assert reply.status_code == 422
    assert "Choose a later departure" in reply.json()["detail"]


def test_tells_the_browser_when_to_try_again(client, calm_and_windy, monkeypatch):
    def busy(*args):
        raise ServiceBusy("weather", retry_after=20)

    monkeypatch.setattr(planner, "fetch_forecasts", busy)
    reply = ask(client)
    assert reply.status_code == 503
    assert reply["Retry-After"] == "20"
    assert "20 seconds" in reply.json()["detail"]


class Reply:
    def __init__(self, body):
        self.body = body

    def raise_for_status(self):
        pass

    def json(self):
        return self.body


def test_finds_an_address(client, monkeypatch):
    match = {
        "matchedAddress": "350 5TH AVE, NEW YORK, NY, 10118",
        "coordinates": {"x": -73.98508, "y": 40.74785},
    }
    reply = Reply({"result": {"addressMatches": [match]}})
    monkeypatch.setattr(places.session, "get", lambda *args, **kwargs: reply)
    assert client.get(reverse("places"), {"q": "350 5th ave new york"}).json() == [
        {"name": "350 5th Ave", "detail": "New York, NY 10118", "lat": 40.74785, "lon": -73.98508}
    ]


def test_finds_a_small_town_with_its_state_and_asks_only_once(client, monkeypatch):
    asked = []

    def get(url, params, **kwargs):
        asked.append(params["name"])
        if params["name"] != "Wamsutter":
            return Reply({})
        town = {
            "name": "Wamsutter",
            "feature_code": "PPL",
            "latitude": 41.67,
            "longitude": -107.97,
            "admin1": "Wyoming",
        }
        return Reply({"results": [{**town, "latitude": 51.5}, {**town, "feature_code": "MT"}, town]})

    monkeypatch.setattr(places.session, "get", get)
    for _ in range(2):
        reply = client.get(reverse("places"), {"q": "Wamsutter, WY"})
        assert reply.json() == [{"name": "Wamsutter", "detail": "Wyoming", "lat": 41.67, "lon": -107.97}]
    assert asked == ["Wamsutter, WY", "Wamsutter"]


def test_place_search_fails_with_a_clear_error(client, monkeypatch):
    def get(*args, **kwargs):
        raise requests.ConnectionError

    monkeypatch.setattr(places.session, "get", get)
    reply = client.get(reverse("places"), {"q": "Wamsutter"})
    assert reply.status_code == 503
    assert "place search" in reply.json()["detail"]


def test_place_search_needs_two_letters(client):
    assert client.get(reverse("places"), {"q": "a"}).status_code == 400
