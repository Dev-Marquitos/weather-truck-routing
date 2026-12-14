"""The risk rules of the assignment. This is the only place where they live."""

from bisect import bisect_right
from collections.abc import Sequence
from dataclasses import dataclass
from enum import IntEnum

from .weather import Weather


class Risk(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


# Where Moderate, High, Severe and No Travel begin.
WIND_MPH = (25, 35, 45, 55)
RAIN_IN_H = (0.10, 0.25, 0.50, 1.00)
SNOW_IN_H = (0.5, 1.0, 2.0, 3.0)

HEAVY_LB = 30_000
VERY_HEAVY_LB = 40_000


@dataclass(frozen=True)
class Assessment:
    wind: Risk
    rain: Risk
    snow: Risk
    load_rule: bool  # True when the load made the wind risk worse

    @property
    def level(self) -> Risk:
        return max(self.wind, self.rain, self.snow)


def assess(weather: Weather, load_lb: float) -> Assessment:
    wind = wind_risk(weather.wind_mph, load_lb)
    return Assessment(
        wind=wind,
        rain=precipitation_risk(weather.rain_in_h, RAIN_IN_H),
        snow=precipitation_risk(weather.snow_in_h, SNOW_IN_H),
        load_rule=wind > wind_risk(weather.wind_mph, load_lb=0),
    )


def wind_risk(mph: float, load_lb: float) -> Risk:
    risk = Risk(bisect_right(WIND_MPH, mph))
    if risk is Risk.SEVERE and load_lb > HEAVY_LB:
        return Risk.NO_TRAVEL
    if risk is Risk.HIGH and load_lb > VERY_HEAVY_LB:
        return Risk.SEVERE
    return risk


def precipitation_risk(inches_per_hour: float, limits: Sequence[float]) -> Risk:
    """A value on a shared limit (0.25 is in two columns) gets the higher risk.

    The last limit is different: No Travel needs *more* than 1.00 in/h of rain or 3.0 of snow.
    """
    if inches_per_hour > limits[-1]:
        return Risk.NO_TRAVEL
    return Risk(bisect_right(limits[:-1], inches_per_hour))


def heat(value: float, limits: Sequence[float], levels: Sequence[Risk] = tuple(Risk)) -> int:
    """The same risk as a smooth number for the heat map, from 0 to 100.

    Moderate begins at 25, High at 50, Severe at 75 and No Travel at 100. `levels` has the
    risk of each band, because a heavy load can make a band jump one level.
    """
    band = bisect_right(limits, value)
    level = levels[band]
    if level is Risk.NO_TRAVEL:
        return 100
    start = limits[band - 1] if band else 0
    return round(25 * (level + (value - start) / (limits[band] - start)))


def wind_levels(load_lb: float) -> list[Risk]:
    """The risk of each wind band for this load."""
    return [wind_risk(mph, load_lb) for mph in (0, *WIND_MPH)]
