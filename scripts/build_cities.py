"""Creates frontend/src/data/cities.json, the list for the instant city search.

The data is from GeoNames (CC BY 4.0). You only need this to change the list:

    pip install geonamescache
    python scripts/build_cities.py
"""

import json
from pathlib import Path

from geonamescache import GeonamesCache

MIN_POPULATION = 5_000
WEST, SOUTH, EAST, NORTH = -125.0, 24.0, -66.5, 50.5
COUNTRIES = {"US", "CA", "MX"}
# GeoNames uses numbers for the provinces of Canada.
PROVINCES = {
    "01": "AB",
    "02": "BC",
    "03": "MB",
    "04": "NB",
    "05": "NL",
    "07": "NS",
    "08": "ON",
    "09": "PE",
    "10": "QC",
    "11": "SK",
}


def region(city: dict) -> str:
    if city["countrycode"] == "MX":
        return "Mexico"
    return PROVINCES[city["admin1code"]] if city["countrycode"] == "CA" else city["admin1code"]


cities = [
    city
    for city in GeonamesCache(min_city_population=MIN_POPULATION).get_cities().values()
    if city["countrycode"] in COUNTRIES
    and SOUTH <= city["latitude"] <= NORTH
    and WEST <= city["longitude"] <= EAST
]
cities.sort(key=lambda city: -city["population"])  # The biggest city is the best suggestion
rows = [[c["name"], region(c), round(c["latitude"], 4), round(c["longitude"], 4)] for c in cities]
target = Path(__file__).parent.parent / "frontend" / "src" / "data" / "cities.json"
lines = ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows)
target.write_text(f"[\n{lines}\n]\n", encoding="utf-8", newline="\n")
print(f"{len(rows)} cities, {target.stat().st_size // 1024} KB")
