import time

import pytest

from trips.services import weather
from trips.services.errors import OutsideForecast, ServiceBusy, ServiceUnavailable
from trips.services.weather import fetch_forecasts, parse_forecast

from .conftest import make_forecast

HOUR = 3600


def test_wind_is_interpolated_between_two_hours():
    forecast = make_forecast(wind=[20.0, 30.0, 30.0])
    assert forecast.at(0).wind_mph == 20
    assert forecast.at(0.5 * HOUR).wind_mph == 25


def test_rain_uses_the_hour_that_contains_the_moment():
    # Each value is the rain of the hour before it: 0.40 fell between 01:00 and 02:00.
    forecast = make_forecast(rain=[0.0, 0.1, 0.4, 0.0], wind=[0.0] * 4, gust=[0.0] * 4, snow=[0.0] * 4)
    assert forecast.at(0.9 * HOUR).rain_in_h == 0.1
    assert forecast.at(1.0 * HOUR).rain_in_h == 0.4
    assert forecast.at(1.9 * HOUR).rain_in_h == 0.4


def test_values_are_rounded_like_the_risk_table():
    result = make_forecast(wind=34.6, rain=0.096, snow=0.46).at(HOUR)
    assert (result.wind_mph, result.rain_in_h, result.snow_in_h) == (35, 0.1, 0.5)


@pytest.mark.parametrize("moment", [-1, 23 * HOUR, 50 * HOUR])
def test_a_moment_outside_the_forecast_is_an_error(moment):
    with pytest.raises(OutsideForecast):
        make_forecast(hours=24).at(moment)


def test_parse_joins_rain_and_showers_and_stops_at_the_first_empty_hour():
    forecast = parse_forecast(
        {
            "timezone": "America/Chicago",
            "hourly": {
                "time": [0, 3600, 7200],
                "wind_speed_10m": [10, 11, None],
                "wind_gusts_10m": [20, None, None],
                "rain": [0.1, 0.2, None],
                "showers": [0.3, 0.0, None],
                "snowfall": [0.0, 1.5, None],
            },
        }
    )
    assert forecast.wind == [10, 11]
    assert forecast.gust == [20, 0.0]
    assert forecast.rain == [0.4, 0.2]
    assert forecast.snow == [0.0, 1.5]


def test_forecasts_are_asked_in_groups_and_only_once(monkeypatch):
    calls = []

    def download(places, days):
        calls.append(len(places))
        return [make_forecast() for _ in places]

    monkeypatch.setattr(weather, "download", download)
    places = [(40 + i / 10, -90.0) for i in range(150)]
    assert set(fetch_forecasts(places, time.time())) == set(places)
    assert sorted(calls) == [50, 100]
    fetch_forecasts(places, time.time())
    assert len(calls) == 2


def test_a_far_departure_asks_for_more_days():
    now = time.time()
    assert weather.days_until(now + 3 * 24 * HOUR) == 7
    assert weather.days_until(now + 9 * 24 * HOUR) == 16


class Reply:
    def __init__(self, status_code, headers=None, body=None):
        self.status_code, self.headers, self.body = status_code, headers or {}, body

    def raise_for_status(self):
        pass

    def json(self):
        if self.body is None:
            raise ValueError
        return self.body


def test_the_limit_of_the_free_service_says_when_to_try_again(monkeypatch):
    reply = Reply(429, {"X-RateLimit-Reset": str(time.time() + 30)})
    monkeypatch.setattr(weather.session, "get", lambda *args, **kwargs: reply)
    with pytest.raises(ServiceBusy) as error:
        fetch_forecasts([(40.0, -90.0)], time.time())
    assert 29 <= error.value.wait <= 32


def test_a_broken_answer_is_a_clear_error(monkeypatch):
    monkeypatch.setattr(weather.session, "get", lambda *args, **kwargs: Reply(200))
    with pytest.raises(ServiceUnavailable):
        fetch_forecasts([(40.0, -90.0)], time.time())
