"""HTTP helper that respects the limits of the free public servers."""

import threading
import time
from urllib.parse import urlsplit

import requests
from django.conf import settings


class PoliteSession(requests.Session):
    """A session that never starts two requests to the same host too close together.

    The public OSRM servers allow one request per second, so `gap_s` is 1 there.
    """

    def __init__(self, gap_s: float = 0.0):
        super().__init__()
        self.headers["User-Agent"] = settings.USER_AGENT
        self._gap_s = gap_s
        self._next_start: dict[str, float] = {}
        self._lock = threading.Lock()

    def wait_for(self, url: str) -> float:
        """Seconds until this host can be called again."""
        return max(0.0, self._next_start.get(urlsplit(url).netloc, 0.0) - time.monotonic())

    def request(self, method, url, **kwargs):
        with self._lock:
            delay = self.wait_for(url)
            self._next_start[urlsplit(url).netloc] = time.monotonic() + delay + self._gap_s
        time.sleep(delay)
        return super().request(method, url, **kwargs)
