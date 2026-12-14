"""Finds addresses and small towns. The browser already has a list of the cities."""

from string import capwords

import requests
from django.conf import settings
from django.core.cache import cache

from .errors import ServiceUnavailable
from .http import PoliteSession

CACHE_S = 24 * 3600
LIMIT = 6
TIMEOUT_S = 8
# Lower 48 states and the closest part of Canada and Mexico
SOUTH, NORTH = 24.0, 50.5
WEST, EAST = -125.0, -66.5
session = PoliteSession()


def search_places(text: str) -> list[dict]:
    """Up to six places as {"name", "detail", "lat", "lon"}."""
    text = " ".join(text.split())
    key = f"places:{text.lower().encode().hex()}"
    found = cache.get(key)
    if found is None:
        has_number = any(char.isdigit() for char in text)
        try:
            found = find_addresses(text) if has_number else find_towns(text)
        except (requests.RequestException, KeyError, ValueError) as error:
            raise ServiceUnavailable("place search") from error
        cache.set(key, found, CACHE_S)
    return found


def find_addresses(text: str) -> list[dict]:
    """The geocoder of the US Census Bureau needs the street and the city (or the ZIP code)."""
    params = {"address": text, "benchmark": "Public_AR_Current", "format": "json"}
    matches = ask(settings.CENSUS_GEOCODER_URL, params)["result"]["addressMatches"]
    places = []
    for match in matches[:LIMIT]:
        # It looks like "350 5TH AVE, NEW YORK, NY, 10118"
        street, city, state, zip_code = match["matchedAddress"].split(", ")
        point = match["coordinates"]
        detail = f"{capwords(city)}, {state} {zip_code}"
        places.append(place(capwords(street), detail, point["y"], point["x"]))
    return places


def find_towns(text: str) -> list[dict]:
    """The service wants only the name, so for "Wamsutter, WY" we try again without the last word."""
    for name in (text, text.rpartition(" ")[0].rstrip(",")):
        if len(name) < 2:
            break
        results = ask(settings.TOWN_GEOCODER_URL, {"name": name, "count": 50}).get("results", [])
        towns = [
            place(town["name"], town.get("admin1") or town["country"], town["latitude"], town["longitude"])
            for town in results
            if town["feature_code"].startswith("PPL")  # Populated places, not mountains or lakes
            and SOUTH <= town["latitude"] <= NORTH
            and WEST <= town["longitude"] <= EAST
        ]
        if towns:
            return towns[:LIMIT]
    return []


def ask(url: str, params: dict) -> dict:
    reply = session.get(url, params=params, timeout=TIMEOUT_S)
    reply.raise_for_status()
    return reply.json()


def place(name: str, detail: str, lat: float, lon: float) -> dict:
    return {"name": name, "detail": detail, "lat": round(lat, 5), "lon": round(lon, 5)}
