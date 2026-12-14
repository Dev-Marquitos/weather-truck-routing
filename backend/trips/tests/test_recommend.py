"""The order of the assignment: Severe miles, High miles, average risk, travel time."""

from trips.services.recommend import Summary, duration, explain
from trips.services.risk import Risk

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = Risk


def summary(hours, *stretches) -> Summary:
    return Summary.of(stretches, hours)


def best_first(*summaries):
    return sorted(summaries, key=Summary.sort_key)


def test_average_risk_is_weighted_by_miles():
    result = summary(10, (LOW, 300), (HIGH, 100))
    assert result.average_risk == 0.5
    assert result.miles == (300, 0, 100, 0, 0)


def test_fewer_severe_miles_win_over_everything_else():
    severe = summary(5, (LOW, 490), (SEVERE, 10))
    high = summary(9, (LOW, 100), (HIGH, 400))
    assert best_first(severe, high)[0] is high


def test_then_fewer_high_miles():
    high = summary(5, (LOW, 450), (HIGH, 50))
    moderate = summary(9, (LOW, 10), (MODERATE, 490))
    assert best_first(high, moderate)[0] is moderate


def test_then_the_lowest_average_risk():
    windy = summary(5, (LOW, 250), (MODERATE, 250))
    calm = summary(9, (LOW, 450), (MODERATE, 50))
    assert best_first(windy, calm)[0] is calm


def test_then_the_fastest():
    slow, fast = summary(9, (LOW, 500)), summary(5, (LOW, 480))
    assert best_first(slow, fast)[0] is fast


def test_time_only_decides_when_the_risk_is_the_same():
    slow = summary(9, (LOW, 490), (MODERATE, 10))  # 0.02
    fast = summary(5, (LOW, 480), (MODERATE, 20))  # 0.04
    assert best_first(slow, fast)[0] is slow
    assert explain([slow, fast], "I-80")[1] == [
        "Route 2 has a higher average risk (0.04 against 0.02). The safer road takes 4 h 00 min more."
    ]


def test_no_travel_is_worse_than_severe():
    blocked = summary(5, (LOW, 490), (NO_TRAVEL, 10))
    severe = summary(9, (SEVERE, 500))
    assert best_first(blocked, severe)[0] is severe


def test_explains_the_rule_that_decided_and_its_cost():
    headline, reasons = explain(
        [
            summary(10.5, (LOW, 500)),
            summary(9, (LOW, 455), (SEVERE, 45)),
            summary(12, (LOW, 500)),
        ],
        name="I-80",
    )
    assert headline == "Take route 1: I-80"
    assert reasons == [
        "Route 2 has 45 Severe miles and route 1 has none. The safer road takes 1 h 30 min more.",
        "Route 3 has the same risk but takes 1 h 30 min longer.",
    ]


def test_two_routes_can_be_equal():
    _, reasons = explain([summary(10, (LOW, 500)), summary(10.001, (LOW, 510))], name="I-80")
    assert reasons == ["Route 2 has the same risk and the same time."]


def test_warns_when_no_route_is_possible():
    headline, reasons = explain([summary(5, (NO_TRAVEL, 10)), summary(6, (NO_TRAVEL, 30))], name="I-80")
    assert headline == "Do not leave at this time"
    assert "No Travel" in reasons[0]


def test_duration_text():
    assert duration(0.5) == "30 min"
    assert duration(1.999) == "2 h 00 min"
