import type { Place } from "../api";

const CHICAGO = { name: "Chicago", detail: "Illinois", lat: 41.85, lon: -87.65 };
const DENVER = { name: "Denver", detail: "Colorado", lat: 39.7392, lon: -104.9847 };
const CHEYENNE = { name: "Cheyenne", detail: "Wyoming", lat: 41.14, lon: -104.8202 };
const SALT_LAKE_CITY = { name: "Salt Lake City", detail: "Utah", lat: 40.7608, lon: -111.8911 };
const ATLANTA = { name: "Atlanta", detail: "Georgia", lat: 33.749, lon: -84.388 };
const NEW_YORK = { name: "New York City", detail: "New York", lat: 40.7143, lon: -74.006 };

/** Trips to try the app with one click. */
export const EXAMPLES: [Place, Place][] = [
  [CHICAGO, DENVER],
  [CHEYENNE, SALT_LAKE_CITY],
  [ATLANTA, NEW_YORK],
];
