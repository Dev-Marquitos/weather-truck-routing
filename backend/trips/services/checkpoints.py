"""Puts weather checkpoints on a route, every 10, 25 or 50 miles."""

from dataclasses import dataclass
from itertools import pairwise

from .geo import Point
from .osrm import Route

MIN_GAP_MI = 1  # Do not put a checkpoint right before the destination


@dataclass(frozen=True)
class Checkpoint:
    mile: float
    point: Point
    hours: float  # Driving time from the origin
    covers_mi: float  # Miles of road this checkpoint speaks for


def place_checkpoints(route: Route, interval_mi: float) -> list[Checkpoint]:
    """Checkpoints at the origin, every `interval_mi` miles, and at the destination.

    Each one speaks for the road around it, half way to its neighbours. So the miles
    of all the checkpoints add up to the length of the route.
    """
    miles = [0.0]
    while miles[-1] + interval_mi < route.distance_mi - MIN_GAP_MI:
        miles.append(miles[-1] + interval_mi)
    miles.append(route.distance_mi)
    edges = [0.0, *((a + b) / 2 for a, b in pairwise(miles)), route.distance_mi]
    checkpoints = []
    for i, mile in enumerate(miles):
        point, hours = route.at_mile(mile)
        checkpoints.append(Checkpoint(mile, point, hours, covers_mi=edges[i + 1] - edges[i]))
    return checkpoints
