"""Chooses the places where we ask for the weather.

Open-Meteo gives 600 free places per minute, so a coast-to-coast trip with a checkpoint
every 10 miles cannot ask for all of them. We round coordinates to a grid, and the grid
gets wider only when a trip needs it. Short and medium trips use the finest grid, which
is about as fine as the weather models themselves.
"""

from collections.abc import Iterable
from math import ceil, cos, floor, radians, sqrt

from .geo import MILES_PER_DEGREE, Point, distance_mi
from .osrm import Route

GRID_DEG = (0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1.2, 1.6, 2.4, 3.2)
MAX_ON_ROUTES = 300
BESIDE_ROUTES = 120  # About this many
WIDTH_SHARE = 0.05  # Corridor at each side of the road, as a share of the trip length
MIN_WIDTH_MI, MAX_WIDTH_MI = 10, 120


def snap_to_grid(points: Iterable[Point]) -> dict[Point, Point]:
    """For each checkpoint, the place whose forecast it will use."""
    points = list(points)
    for step in GRID_DEG:
        places = {point: snap(point, step) for point in points}
        if len(set(places.values())) <= MAX_ON_ROUTES:
            break
    return places


def snap(point: Point, step: float) -> Point:
    return round(round(point[0] / step) * step, 2), round(round(point[1] / step) * step, 2)


def corridor_width_mi(origin: Point, destination: Point) -> float:
    return min(MAX_WIDTH_MI, max(MIN_WIDTH_MI, distance_mi(origin, destination) * WIDTH_SHARE))


def places_beside(routes: list[Route], width_mi: float) -> set[Point]:
    """Extra places at both sides of the routes, for the heat map."""
    area = sum(route.distance_mi for route in routes) * 2 * width_mi
    spacing_deg = sqrt(area / BESIDE_ROUTES) / MILES_PER_DEGREE
    step = next((step for step in GRID_DEG if step >= spacing_deg), GRID_DEG[-1])
    return {
        place
        for route in routes
        for i in range(ceil(route.distance_mi / width_mi) + 1)
        for place in grid_around(route.at_mile(i * width_mi)[0], width_mi, step)
    }


def grid_around(center: Point, radius_mi: float, step: float) -> list[Point]:
    """Grid places closer than `radius_mi` to a point."""
    lat, lon = center
    high = radius_mi / MILES_PER_DEGREE
    wide = high / cos(radians(lat))
    rows = range(ceil((lat - high) / step), floor((lat + high) / step) + 1)
    columns = range(ceil((lon - wide) / step), floor((lon + wide) / step) + 1)
    places = [(round(row * step, 2), round(column * step, 2)) for row in rows for column in columns]
    return [place for place in places if distance_mi(center, place) <= radius_mi]
