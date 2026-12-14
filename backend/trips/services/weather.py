"""Hourly forecasts from Open-Meteo (free, no key)."""

import time
from collections.abc import Collection
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import requests
from django.conf import settings
from django.core.cache import cache

from .errors import OutsideForecast, ServiceBusy, ServiceUnavailable
from .geo import Point
from .http import PoliteSession

HOUR_S = 3600
PLACES_PER_CALL = 100
CACHE_S = 30 * 60
SHORT_DAYS, MAX_DAYS = 7, 16
session = PoliteSession()


@dataclass(frozen=True)
class Weather:
    """Rounded like the risk table: whole mph, hundredths of rain and tenths of snow."""

    wind_mph: int
    gust_mph: int
    rain_in_h: float
    snow_in_h: float


@dataclass(frozen=True)
class Forecast:
    """Hourly values for one place. Index 0 is `start` (Unix time)."""

    timezone: str
    start: int
    wind: list[float]
    gust: list[float]
    rain: list[float]
    snow: list[float]

    def at(self, moment: float) -> Weather:
        """The weather at any moment, not only at full hours.

        Wind is a reading at the full hour, so we interpolate between two hours.
        Rain and snow are the total of the hour *before* each reading: a truck that
        passes at 14:20 gets the 15:00 value, which covers 14:00 to 15:00.
        """
        hour, part = divmod((moment - self.start) / HOUR_S, 1)
        before, after = int(hour), int(hour) + 1
        if before < 0 or after >= len(self.wind):
            raise OutsideForecast()
        return Weather(
            wind_mph=round(self.wind[before] + (self.wind[after] - self.wind[before]) * part),
            gust_mph=round(self.gust[before] + (self.gust[after] - self.gust[before]) * part),
            rain_in_h=round(self.rain[after], 2),
            snow_in_h=round(self.snow[after], 1),
        )


def fetch_forecasts(places: Collection[Point], until: float) -> dict[Point, Forecast]:
    """Forecasts for many places at once, from the cache when possible."""
    days = days_until(until)
    keys = {place: f"forecast:{days}:{place[0]}:{place[1]}" for place in places}
    cached = cache.get_many(keys.values())
    found = {place: cached[key] for place, key in keys.items() if key in cached}
    missing = [place for place in keys if place not in found]
    groups = [missing[i : i + PLACES_PER_CALL] for i in range(0, len(missing), PLACES_PER_CALL)]
    if groups:
        with ThreadPoolExecutor(max_workers=len(groups)) as pool:
            for group, forecasts in zip(groups, pool.map(lambda g: download(g, days), groups), strict=True):
                found.update(zip(group, forecasts, strict=True))
        cache.set_many({keys[place]: found[place] for place in missing}, CACHE_S)
    return found


def days_until(until: float) -> int:
    """How many days to ask for. Only two sizes, so that different trips share the cache."""
    days = (until - time.time()) / (24 * HOUR_S) + 2  # Today's hours that passed, plus a margin
    return SHORT_DAYS if days <= SHORT_DAYS else MAX_DAYS


def download(places: list[Point], days: int) -> list[Forecast]:
    params = {
        "latitude": ",".join(str(lat) for lat, _ in places),
        "longitude": ",".join(str(lon) for _, lon in places),
        "hourly": "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall",
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timeformat": "unixtime",
        "timezone": "auto",
        "forecast_days": days,
    }
    try:
        reply = session.get(settings.OPEN_METEO_URL, params=params, timeout=20)
        if reply.status_code == 429:
            reset = float(reply.headers.get("X-RateLimit-Reset", time.time() + 60))
            raise ServiceBusy("weather", retry_after=max(1, round(reset - time.time()) + 1))
        reply.raise_for_status()
        data = reply.json()
        return [parse_forecast(item) for item in (data if isinstance(data, list) else [data])]
    except (requests.RequestException, KeyError, ValueError) as error:
        raise ServiceUnavailable("weather") from error


def parse_forecast(data: dict) -> Forecast:
    hourly = data["hourly"]
    wind = hourly["wind_speed_10m"]
    # Some models end before the last day and fill the rest with nulls.
    hours = wind.index(None) if None in wind else len(wind)

    def values(name: str) -> list[float]:
        return [value or 0.0 for value in hourly[name][:hours]]

    return Forecast(
        timezone=data["timezone"],
        start=hourly["time"][0],
        wind=wind[:hours],
        gust=values("wind_gusts_10m"),
        rain=[rain + shower for rain, shower in zip(values("rain"), values("showers"), strict=True)],
        snow=values("snowfall"),
    )
