import pytest

from trips.services.checkpoints import place_checkpoints

from .conftest import make_route

# One degree of latitude is 69.1 miles, so this route has 345.5 miles at 50 mph.
ROUTE = make_route([(35.0, -90.0), (37.0, -90.0), (40.0, -90.0)], mph=50)


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_there_is_a_checkpoint_at_every_interval(interval):
    miles = [checkpoint.mile for checkpoint in place_checkpoints(ROUTE, interval)]
    assert miles[0] == 0
    assert miles[-1] == pytest.approx(ROUTE.distance_mi)
    assert miles[:-1] == [interval * i for i in range(len(miles) - 1)]
    assert miles[-1] - miles[-2] <= interval + 1


def test_the_arrival_time_comes_from_the_route():
    for checkpoint in place_checkpoints(ROUTE, 25):
        assert checkpoint.hours == pytest.approx(checkpoint.mile / 50)


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_the_miles_of_all_checkpoints_add_up_to_the_route(interval):
    checkpoints = place_checkpoints(ROUTE, interval)
    assert sum(checkpoint.covers_mi for checkpoint in checkpoints) == pytest.approx(ROUTE.distance_mi)


def test_a_route_shorter_than_the_interval_has_two_checkpoints():
    short = make_route([(35.0, -90.0), (35.2, -90.0)])
    assert [checkpoint.mile for checkpoint in place_checkpoints(short, 50)] == [0, short.distance_mi]
