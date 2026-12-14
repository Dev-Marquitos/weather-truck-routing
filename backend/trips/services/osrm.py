"""Client for OSRM, an open source routing engine with free public servers.

OSRM answers with the distance and the driving time of every small piece of road.
We keep both, because the arrival time at each checkpoint depends on them.
"""

import re
from bisect import bisect_left, bisect_right
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from functools import cached_property
from itertools import accumulate

import requests
from django.conf import settings

from .errors import NoRouteFound, ServiceUnavailable
from .geo import METERS_PER_MILE, Point, decode_polyline
from .http import PoliteSession

TIMEOUT_S = 25
NO_ROUTE_CODES = {"NoRoute", "NoSegment"}
session = PoliteSession(gap_s=1.0)


@dataclass(frozen=True, eq=False)
class Route:
    """A road path. `miles[i]` and `hours[i]` are counted from the origin to `points[i]`."""

    points: list[Point]
    miles: list[float]
    hours: list[float]
    roads: dict[str, float]  # Miles on each road, in travel order

    @cached_property
    def distance_mi(self) -> float:
        return self.miles[-1]

    @cached_property
    def duration_h(self) -> float:
        return self.hours[-1]

    def at_mile(self, mile: float) -> tuple[Point, float]:
        """Position and driving hours at a given mile of the route."""
        if mile >= self.distance_mi:
            return self.points[-1], self.duration_h
        i = max(0, bisect_right(self.miles, mile) - 1)
        step = self.miles[i + 1] - self.miles[i]
        t = (mile - self.miles[i]) / step if step else 0.0
        (lat1, lon1), (lat2, lon2) = self.points[i], self.points[i + 1]
        point = (lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t)
        return point, self.hours[i] + (self.hours[i + 1] - self.hours[i]) * t

    def between(self, start_mi: float, end_mi: float) -> list[Point]:
        """The shape of the road between two miles."""
        inside = self.points[bisect_right(self.miles, start_mi) : bisect_left(self.miles, end_mi)]
        return [self.at_mile(start_mi)[0], *inside, self.at_mile(end_mi)[0]]


@dataclass(frozen=True)
class Stop:
    """A place the route must touch. `bearing` picks the correct side of a divided highway."""

    point: Point
    bearing: float | None = None


def fetch_routes(stops: Sequence[Stop], alternatives: int = 0) -> list[Route]:
    """Ask OSRM for routes through `stops`. If one server fails, try the next one."""
    path = ";".join(f"{stop.point[1]:.6f},{stop.point[0]:.6f}" for stop in stops)
    params = {
        "alternatives": alternatives or "false",
        "overview": "full",
        "geometries": "polyline6",
        "annotations": "distance,duration",
        "steps": "true",
        "continue_straight": "true",
    }
    if any(stop.bearing is not None for stop in stops):
        params["bearings"] = ";".join(
            "" if stop.bearing is None else f"{stop.bearing:.0f},45" for stop in stops
        )
    # Both servers run the same data, so start with the one that is free sooner.
    for server in sorted(settings.OSRM_SERVERS, key=session.wait_for):
        try:
            url = f"{server}/route/v1/driving/{path}"
            data = session.get(url, params=params, timeout=TIMEOUT_S).json()
        except (requests.RequestException, ValueError):
            continue
        if data.get("code") == "Ok":
            return [parse_route(route) for route in data["routes"]]
        if data.get("code") in NO_ROUTE_CODES:
            raise NoRouteFound()
    raise ServiceUnavailable("routing")


def parse_route(data: dict) -> Route:
    meters, seconds = [0.0], [0.0]
    roads: Counter[str] = Counter()
    for leg in data["legs"]:
        meters += leg["annotation"]["distance"]
        seconds += leg["annotation"]["duration"]
        for step in leg["steps"]:
            roads[road_name(step)] += step["distance"] / METERS_PER_MILE
    points = decode_polyline(data["geometry"])
    if len(points) != len(meters):
        raise ServiceUnavailable("routing")
    # The pieces do not include the time lost at turns, so stretch them to the route total.
    miles_factor = data["distance"] / METERS_PER_MILE / (sum(meters) or 1)
    hours_factor = data["duration"] / 3600 / (sum(seconds) or 1)
    return Route(
        points=points,
        miles=[value * miles_factor for value in accumulate(meters)],
        hours=[value * hours_factor for value in accumulate(seconds)],
        roads=dict(roads),
    )


def road_name(step: dict) -> str:
    """ "I 80 Expr;US 6" becomes "I-80". A road without a number keeps its name."""
    ref = step.get("ref", "").split(";")[0].strip()
    number = re.match(r"([A-Z]+) (\d+[A-Z]?)\b", ref)
    return f"{number[1]}-{number[2]}" if number else ref or step.get("name") or "local roads"
