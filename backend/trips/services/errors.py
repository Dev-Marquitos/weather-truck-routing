"""Errors the API shows to the user. Each one has a message that says what to do next."""

from datetime import datetime

from rest_framework.exceptions import APIException


class NoRouteFound(APIException):
    status_code = 422
    default_code = "no_route"
    default_detail = "There is no road between these two places. Choose another origin or destination."


class OutsideForecast(APIException):
    status_code = 422
    default_code = "outside_forecast"
    default_detail = "The forecast does not cover the whole trip. Choose an earlier departure."


class DepartureInThePast(APIException):
    status_code = 422
    default_code = "departure_in_the_past"

    def __init__(self, now: datetime):
        super().__init__(f"It is already {now:%I:%M %p on %B %d} at the origin. Choose a later departure.")


class ServiceUnavailable(APIException):
    """A third-party API failed."""

    status_code = 503
    default_code = "service_unavailable"

    def __init__(self, service: str, retry_after: int | None = None):
        self.wait = retry_after  # DRF turns this into a Retry-After header
        super().__init__(f"The {service} service is not answering. Try again in a moment.")


class ServiceBusy(ServiceUnavailable):
    """A free API asked us to slow down."""

    default_code = "service_busy"

    def __init__(self, service: str, retry_after: int):
        super().__init__(service, retry_after)
        self.detail = f"The free {service} service needs a pause of {retry_after} seconds."
