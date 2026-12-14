"""Builds the answer of the API: routes, weather, risk and recommendation."""

from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from itertools import groupby
from zoneinfo import ZoneInfo

from django.core.cache import caches

from .alternatives import find_routes
from .checkpoints import Checkpoint, place_checkpoints
from .corridor import corridor_width_mi, places_beside, snap_to_grid
from .errors import DepartureInThePast
from .geo import Point, encode_polyline, simplify
from .osrm import Route
from .recommend import Summary, explain
from .risk import RAIN_IN_H, SNOW_IN_H, WIND_MPH, Assessment, assess, heat, wind_levels
from .weather import HOUR_S, Forecast, Weather, fetch_forecasts

SLIDER_HOURS = 48
FARTHEST_TIMEZONE_H = 14
ROUTES_CACHE_S = 24 * HOUR_S


@dataclass(frozen=True)
class Trip:
    """What the user asks for."""

    origin: Point
    destination: Point
    departure: datetime  # Local time at the origin, without time zone
    load_lb: int
    interval_mi: int


@dataclass(frozen=True)
class Stage:
    """A checkpoint with everything we know about it."""

    checkpoint: Checkpoint
    eta: float
    timezone: str
    weather: Weather
    risk: Assessment


def make_plan(trip: Trip) -> dict:
    routes = cached_routes(trip.origin, trip.destination)
    checkpoints = [place_checkpoints(route, trip.interval_mi) for route in routes]
    nearest = snap_to_grid(checkpoint.point for group in checkpoints for checkpoint in group)
    width_mi = corridor_width_mi(trip.origin, trip.destination)
    places = {*nearest.values(), *places_beside(routes, width_mi)}

    # We learn the time zone of the origin from the forecast, so this first limit is approximate.
    longest = max(SLIDER_HOURS, *(route.duration_h for route in routes))
    until = trip.departure.replace(tzinfo=ZoneInfo("UTC")) + timedelta(hours=longest + FARTHEST_TIMEZONE_H)
    forecasts = fetch_forecasts(places, until.timestamp())
    timezone = forecasts[nearest[checkpoints[0][0].point]].timezone
    departure = departure_time(trip.departure, timezone)

    def stage(checkpoint: Checkpoint) -> Stage:
        forecast = forecasts[nearest[checkpoint.point]]
        eta = departure + checkpoint.hours * HOUR_S
        weather = forecast.at(eta)
        return Stage(checkpoint, eta, forecast.timezone, weather, assess(weather, trip.load_lb))

    stages = [[stage(checkpoint) for checkpoint in group] for group in checkpoints]
    summaries = [
        Summary.of(((s.risk.level, s.checkpoint.covers_mi) for s in group), route.duration_h)
        for route, group in zip(routes, stages, strict=True)
    ]
    names = route_names(routes)
    order = sorted(range(len(routes)), key=lambda i: summaries[i].sort_key())
    headline, reasons = explain([summaries[i] for i in order], names[order[0]])
    return {
        "departure": departure,
        "timezone": timezone,
        "headline": headline,
        "reasons": reasons,
        "routes": [route_json(names[i], routes[i], stages[i], summaries[i]) for i in order],
        "heatmap": heatmap_json(forecasts, departure, trip.load_lb, width_mi),
    }


def cached_routes(origin: Point, destination: Point) -> list[Route]:
    """Roads do not change during the day, so a new departure time or load is much faster."""
    key = f"{origin}:{destination}".replace(" ", "")
    return caches["routes"].get_or_set(key, lambda: find_routes(origin, destination), ROUTES_CACHE_S)


def departure_time(local: datetime, timezone: str) -> float:
    zone = ZoneInfo(timezone)
    now = datetime.now(zone)
    departure = local.replace(tzinfo=zone)
    if departure < now - timedelta(hours=1):
        raise DepartureInThePast(now)
    return departure.timestamp()


def route_json(name: str, route: Route, stages: list[Stage], summary: Summary) -> dict:
    return {
        "name": name,
        "distance_mi": route.distance_mi,
        "duration_h": route.duration_h,
        "arrival": stages[-1].eta,
        "timezone": stages[-1].timezone,
        "average_risk": summary.average_risk,
        "miles_by_risk": summary.miles,
        "segments": segments_json(route, stages),
        "checkpoints": [checkpoint_json(stage) for stage in stages],
    }


def route_names(routes: list[Route]) -> list[str]:
    """The main highways of each route in travel order, such as "I-88, I-80, I-76"."""
    names: list[str] = []
    used: set[str] = set()
    for route in routes:
        longest = sorted(route.roads, key=route.roads.get, reverse=True)
        main = [road for road in longest[:3] if route.roads[road] >= route.distance_mi * 0.15] or longest[:1]
        if in_travel_order(main, route) in names:
            main += [road for road in longest if road not in used][:1]  # What makes it different
        names.append(in_travel_order(main, route))
        used.update(route.roads)
    return names


def in_travel_order(roads: list[str], route: Route) -> str:
    return ", ".join(road for road in route.roads if road in roads)


def checkpoint_json(stage: Stage) -> dict:
    lat, lon = stage.checkpoint.point
    return {
        "mile": round(stage.checkpoint.mile, 1),
        "covers_mi": round(stage.checkpoint.covers_mi, 1),
        "lat": round(lat, 5),
        "lon": round(lon, 5),
        "eta": round(stage.eta),
        "timezone": stage.timezone,
        **asdict(stage.weather),
        "risk": stage.risk.level,
        "wind_risk": stage.risk.wind,
        "rain_risk": stage.risk.rain,
        "snow_risk": stage.risk.snow,
        "load_rule": stage.risk.load_rule,
    }


def segments_json(route: Route, stages: list[Stage]) -> list[dict]:
    """The road cut where the risk changes, so that the map can paint each piece."""
    segments, start = [], 0.0
    for risk, group in groupby(stages, key=lambda stage: stage.risk.level):
        end = start + sum(stage.checkpoint.covers_mi for stage in group)
        path = simplify(route.between(start, end), tolerance_mi=min(0.05, route.distance_mi / 20_000))
        segments.append({"risk": risk, "path": encode_polyline(path)})
        start = end
    return segments


def heatmap_json(forecasts: dict[Point, Forecast], departure: float, load_lb: int, width_mi: float) -> dict:
    """The risk around the routes for each hour of the slider."""
    levels = wind_levels(load_lb)
    wind, rain, snow = [], [], []
    for forecast in forecasts.values():
        hours = [forecast.at(departure + hour * HOUR_S) for hour in range(SLIDER_HOURS + 1)]
        wind.append([heat(weather.wind_mph, WIND_MPH, levels) for weather in hours])
        rain.append([heat(weather.rain_in_h, RAIN_IN_H) for weather in hours])
        snow.append([heat(weather.snow_in_h, SNOW_IN_H) for weather in hours])
    return {"width_mi": width_mi, "places": list(forecasts), "wind": wind, "rain": rain, "snow": snow}
