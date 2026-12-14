"""Compares the routes and explains the choice in plain words."""

from collections.abc import Iterable
from dataclasses import dataclass

from .risk import Risk

LABELS = {Risk.NO_TRAVEL: "No Travel", Risk.SEVERE: "Severe", Risk.HIGH: "High"}


@dataclass(frozen=True)
class Summary:
    """What matters about a route for the decision, with the same numbers that the user sees."""

    miles: tuple[int, ...]  # Miles in each risk level, from Low to No Travel
    average_risk: float  # 0 (all Low) to 4 (all No Travel), weighted by miles
    duration_h: float

    @classmethod
    def of(cls, stretches: Iterable[tuple[Risk, float]], duration_h: float) -> "Summary":
        """`stretches` has the risk and the miles of each piece of road."""
        miles = [0.0] * len(Risk)
        for risk, length in stretches:
            miles[risk] += length
        average = sum(risk * length for risk, length in enumerate(miles)) / sum(miles)
        return cls(tuple(map(round, miles)), round(average, 2), duration_h)

    def sort_key(self) -> tuple[float, ...]:
        """The order of the assignment: Severe miles, High miles, average risk, time.

        The assignment does not say where No Travel goes. It is worse than Severe, so it is first.
        """
        return (
            self.miles[Risk.NO_TRAVEL],
            self.miles[Risk.SEVERE],
            self.miles[Risk.HIGH],
            self.average_risk,
            self.duration_h,
        )


def explain(ranked: list[Summary], name: str) -> tuple[str, list[str]]:
    """A headline and the reasons for the first route, which is the best one and has this `name`."""
    best, *others = ranked
    blocked = best.miles[Risk.NO_TRAVEL]
    if blocked:
        headline = "Do not leave at this time"
        reasons = [f"Every route crosses No Travel weather. Route 1 has the fewest miles of it: {blocked}."]
    else:
        headline = f"Take route 1: {name}"
        reasons = []
    return headline, reasons + [compare(best, other, number) for number, other in enumerate(others, 2)]


def compare(best: Summary, other: Summary, number: int) -> str:
    """The first rule of the assignment that separates the best route from another one."""
    name, cost = f"Route {number}", price(best, other)
    for risk, label in LABELS.items():
        mine, theirs = best.miles[risk], other.miles[risk]
        if mine != theirs:
            return f"{name} has {theirs} {label} miles and route 1 has {mine or 'none'}.{cost}"
    if best.average_risk != other.average_risk:
        averages = f"{other.average_risk:.2f} against {best.average_risk:.2f}"
        return f"{name} has a higher average risk ({averages}).{cost}"
    longer = round((other.duration_h - best.duration_h) * 60)
    if longer == 0:
        return f"{name} has the same risk and the same time."
    return f"{name} has the same risk but takes {duration(longer / 60)} longer."


def price(best: Summary, other: Summary) -> str:
    """What the safer route costs, if it is the slower one."""
    extra = best.duration_h - other.duration_h
    return f" The safer road takes {duration(extra)} more." if round(extra * 60) > 0 else ""


def duration(hours: float) -> str:
    minutes = round(hours * 60)
    return f"{minutes // 60} h {minutes % 60:02d} min" if minutes >= 60 else f"{minutes} min"
