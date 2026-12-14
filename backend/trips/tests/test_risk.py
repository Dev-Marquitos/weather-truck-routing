"""Every limit of the tables in the assignment, at both sides."""

import pytest

from trips.services.risk import (
    RAIN_IN_H,
    SNOW_IN_H,
    WIND_MPH,
    Risk,
    assess,
    heat,
    precipitation_risk,
    wind_levels,
    wind_risk,
)
from trips.services.weather import Weather

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = Risk


@pytest.mark.parametrize(
    ("mph", "expected"),
    [
        (0, LOW),
        (24, LOW),
        (25, MODERATE),
        (34, MODERATE),
        (35, HIGH),
        (44, HIGH),
        (45, SEVERE),
        (54, SEVERE),
        (55, NO_TRAVEL),
        (90, NO_TRAVEL),
    ],
)
def test_wind_with_a_light_load(mph, expected):
    assert wind_risk(mph, load_lb=20_000) is expected


@pytest.mark.parametrize(
    ("inches", "expected"),
    [
        (0, LOW),
        (0.09, LOW),
        (0.10, MODERATE),
        (0.24, MODERATE),
        (0.25, HIGH),
        (0.49, HIGH),
        (0.50, SEVERE),
        (1.00, SEVERE),
        (1.01, NO_TRAVEL),
    ],
)
def test_rain(inches, expected):
    assert precipitation_risk(inches, RAIN_IN_H) is expected


@pytest.mark.parametrize(
    ("inches", "expected"),
    [
        (0, LOW),
        (0.4, LOW),
        (0.5, MODERATE),
        (0.9, MODERATE),
        (1.0, HIGH),
        (1.9, HIGH),
        (2.0, SEVERE),
        (3.0, SEVERE),
        (3.1, NO_TRAVEL),
    ],
)
def test_snow(inches, expected):
    assert precipitation_risk(inches, SNOW_IN_H) is expected


@pytest.mark.parametrize(
    ("mph", "load_lb", "expected"),
    [
        # 45-54 mph: more than 30,000 lb is No Travel
        (45, 30_000, SEVERE),
        (45, 30_001, NO_TRAVEL),
        (54, 30_001, NO_TRAVEL),
        # 35-44 mph: more than 40,000 lb is Severe
        (35, 40_000, HIGH),
        (35, 40_001, SEVERE),
        (44, 40_001, SEVERE),
        # 55 mph or more: No Travel for any load
        (55, 0, NO_TRAVEL),
        # Below 35 mph the load changes nothing
        (34, 80_000, MODERATE),
        (24, 80_000, LOW),
    ],
)
def test_load_rules(mph, load_lb, expected):
    assert wind_risk(mph, load_lb) is expected


def weather(wind=0, rain=0.0, snow=0.0) -> Weather:
    return Weather(wind_mph=wind, gust_mph=wind, rain_in_h=rain, snow_in_h=snow)


def test_the_worst_condition_decides_the_level():
    result = assess(weather(wind=26, rain=0.3, snow=0.1), load_lb=10_000)
    assert (result.wind, result.rain, result.snow) == (MODERATE, HIGH, LOW)
    assert result.level is HIGH


def test_says_when_the_load_made_the_risk_worse():
    assert assess(weather(wind=40), load_lb=45_000).load_rule
    assert not assess(weather(wind=40), load_lb=40_000).load_rule
    assert not assess(weather(wind=60), load_lb=45_000).load_rule


def test_heat_grows_with_the_wind_and_keeps_the_levels():
    values = [heat(mph, WIND_MPH) for mph in range(80)]
    assert values == sorted(values)
    assert [values[mph] for mph in (0, *WIND_MPH, 79)] == [0, 25, 50, 75, 100, 100]


@pytest.mark.parametrize("load_lb", [0, 30_001, 40_001])
def test_heat_agrees_with_the_risk_for_every_load(load_lb):
    for mph in range(80):
        level = min(4, heat(mph, WIND_MPH, wind_levels(load_lb)) // 25)
        assert level == wind_risk(mph, load_lb)
