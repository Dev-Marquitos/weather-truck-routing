"""Finds three different routes for a trip.

OSRM returns only one or two routes for most trips. To reach three we ask for detours:

1. Take a point to the left and to the right of the trip.
2. Ask for a route through that point. It may leave the highway just to touch it.
3. So find the longest new stretch of road in that route, and ask again through the
   middle of that stretch. Now the truck stays on the main road.
"""

from concurrent.futures import Future, ThreadPoolExecutor
from functools import lru_cache

from .geo import Point, bearing_deg, distance_mi, move
from .osrm import Route, Stop, fetch_routes

ROUTES_WANTED = 3
HIGHWAY_MPH, ANY_ROAD_MPH = 48, 30

# How much longer a route may take than the fastest one, and how much road it may share
# with the others. The second pair is for trips with few roads, like Portland-Seattle.
GOOD = (1.4, 0.85)
ACCEPTABLE = (1.7, 0.93)

# Where to look for detours: how far along the trip, how far to the side (both as a share
# of the trip length) and the limits to apply. The last two find ways around a city.
DETOURS = (
    (0.5, 0.22, GOOD),
    (0.5, 0.12, GOOD),
    (0.5, 0.35, GOOD),
    (0.8, 0.12, ACCEPTABLE),
    (0.2, 0.12, ACCEPTABLE),
)

# To compare routes we mark the map cells that each one touches.
Cell = tuple[int, int]
CELL_DEG = 0.02  # About 1.4 miles
STEP_MI = 0.5


def find_routes(origin: Point, destination: Point) -> list[Route]:
    """Up to three different routes, the fastest first."""
    ends = (Stop(origin), Stop(destination))
    found: list[Route] = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        direct = pool.submit(fetch_routes, ends, alternatives=ROUTES_WANTED)
        for along, aside, limits in DETOURS:
            jobs = [pool.submit(rough_detour, origin, destination, along, aside, side) for side in (-90, 90)]
            found = found or direct.result()
            known = pick_different(found, *limits)
            roads = [new_road(route, known) for job in jobs if (route := optional(job))]
            jobs = [pool.submit(fetch_routes, (ends[0], road, ends[1])) for road in roads if road]
            found += [routes[0] for job in jobs if (routes := optional(job))]
            chosen = pick_different(found, *limits)
            if len(chosen) == ROUTES_WANTED:
                break
    return chosen


def optional(job: Future):
    """The result of a detour request, or None. The trip is still useful without a detour."""
    return None if job.exception() else job.result()


def rough_detour(origin: Point, destination: Point, along: float, aside: float, side: int) -> Route:
    """A route through a point beside the straight line of the trip."""
    length = distance_mi(origin, destination)
    center = move(origin, bearing_deg(origin, destination), length * along)
    beside = move(center, bearing_deg(center, destination) + side, length * aside)
    return fetch_routes((Stop(origin), Stop(beside), Stop(destination)))[0]


def new_road(route: Route, known: list[Route]) -> Stop | None:
    """The middle of the longest stretch that the known routes do not use. Highways first."""
    for min_mph in (HIGHWAY_MPH, ANY_ROAD_MPH):
        start, end = longest_new_stretch(route, known, min_mph)
        if end - start >= min(8, route.distance_mi / 10):
            middle = (start + end) / 2
            point, ahead = route.at_mile(middle)[0], route.at_mile(middle + 0.1)[0]
            return Stop(point, bearing_deg(point, ahead))
    return None


def longest_new_stretch(route: Route, known: list[Route], min_mph: float) -> tuple[float, float]:
    """The first and last mile of the stretch."""
    steps = steps_of(route)
    used = frozenset[Cell]().union(*(footprint(other) for other in known))
    twice = driven_twice(steps)
    best, start = (0.0, 0.0), None
    for i in range(1, len(steps)):
        hours = route.at_mile(i * STEP_MI)[1] - route.at_mile((i - 1) * STEP_MI)[1]
        if min_mph * hours > STEP_MI or i in twice or touches(steps[i], used):
            start = None
            continue
        start = i if start is None else start
        best = max(best, (start * STEP_MI, i * STEP_MI), key=lambda stretch: stretch[1] - stretch[0])
    return best


def driven_twice(steps: list[Cell], gap: int = 12) -> set[int]:
    """Steps on a road that the route takes to go out and to come back."""
    visits: dict[Cell, list[int]] = {}
    for i, cell in enumerate(steps):
        visits.setdefault(cell, []).append(i)
    return {i for indexes in visits.values() for i in indexes if indexes[-1] - indexes[0] > gap}


def pick_different(found: list[Route], max_time_ratio: float, max_shared: float) -> list[Route]:
    """The fastest route plus the ones that differ most from it, sorted by driving time."""
    fastest = min(found, key=lambda route: route.duration_h)
    chosen = [fastest]
    rest = [r for r in found if r is not fastest and r.duration_h <= fastest.duration_h * max_time_ratio]
    while rest and len(chosen) < ROUTES_WANTED:
        shared = {route: max(road_in_common(route, other) for other in chosen) for route in rest}
        # Round to tenths, so that between similar options the faster one wins.
        best = min(rest, key=lambda route: (round(shared[route], 1), route.duration_h))
        rest.remove(best)
        if shared[best] <= max_shared:
            chosen.append(best)
    return sorted(chosen, key=lambda route: route.duration_h)


def road_in_common(a: Route, b: Route) -> float:
    """0 = different roads, 1 = one route contains the other (even if it adds a useless detour)."""
    return max(overlap(footprint(a), footprint(b)), overlap(footprint(b), footprint(a)))


def overlap(mine: frozenset[Cell], other: frozenset[Cell]) -> float:
    return sum(touches(cell, other) for cell in mine) / len(mine)


def touches(cell: Cell, cells: frozenset[Cell]) -> bool:
    row, column = cell
    return any((row + i, column + j) in cells for i in (-1, 0, 1) for j in (-1, 0, 1))


@lru_cache(maxsize=32)
def footprint(route: Route) -> frozenset[Cell]:
    """The map cells that a route touches."""
    return frozenset(steps_of(route))


def steps_of(route: Route) -> list[Cell]:
    """The cell of the route at every half mile."""
    points = (route.at_mile(i * STEP_MI)[0] for i in range(int(route.distance_mi / STEP_MI) + 1))
    return [(round(lat / CELL_DEG), round(lon / CELL_DEG)) for lat, lon in points]
