from itertools import pairwise

import pytest
from django.core.cache import caches

from trips.services.geo import distance_mi
from trips.services.http import PoliteSession
from trips.services.osrm import Route
from trips.services.weather import Forecast


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """A test that forgets to replace a service must fail, not call the real one."""

    def refuse(*args, **kwargs):
        raise AssertionError("Tests must not use the network")

    monkeypatch.setattr(PoliteSession, "request", refuse)


@pytest.fixture(autouse=True)
def empty_caches():
    for cache in caches.all():
        cache.clear()


def make_route(points, mph=50.0, roads=None) -> Route:
    """A route that goes straight from point to point at a constant speed."""
    miles = [0.0]
    for a, b in pairwise(points):
        miles.append(miles[-1] + distance_mi(a, b))
    return Route(points, miles, [mile / mph for mile in miles], roads or {"I-80": miles[-1]})


def make_forecast(start=0, hours=24 * 7, wind=5.0, gust=10.0, rain=0.0, snow=0.0, timezone="UTC") -> Forecast:
    """The same weather in all the hours. A list gives different values."""

    def series(value):
        return value if isinstance(value, list) else [value] * hours

    return Forecast(timezone, start, series(wind), series(gust), series(rain), series(snow))
