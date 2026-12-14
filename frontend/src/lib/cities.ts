import type { Place } from "../api";

type Row = [name: string, region: string, lat: number, lon: number];

export interface City {
  place: Place;
  /** Texts that find this city: "dallas tx" and "dallas texas". */
  keys: string[];
}

const LIMIT = 6;
let cities: Promise<City[]> | undefined;

/**
 * The cities of the United States and Canada, and the north of Mexico. They are in the app,
 * so the suggestions are instant and do not use a free service.
 */
export function loadCities(): Promise<City[]> {
  cities ??= import("../data/cities.json").then((file) => indexCities(file.default as Row[]));
  return cities;
}

export function indexCities(rows: Row[]): City[] {
  return rows.map(([name, region, lat, lon]) => ({
    place: { name, detail: REGIONS[region] ?? region, lat, lon },
    keys: [normalize(`${name} ${region}`), normalize(`${name} ${REGIONS[region] ?? ""}`)],
  }));
}

/** The list is sorted by population, so the first matches are the best ones. */
export function findCities(cities: City[], text: string): Place[] {
  const query = normalize(text);
  if (!query) return [];
  const found: Place[] = [];
  for (const city of cities) {
    if (city.keys.some((key) => key.startsWith(query))) found.push(city.place);
    if (found.length === LIMIT) break;
  }
  return found;
}

/** "Saint-Jérôme, QC" becomes "st jerome qc". */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f.']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bsaint\b/g, "st")
    .trimStart();
}

const REGIONS: Record<string, string> = {
  AL: "Alabama",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  AB: "Alberta",
  BC: "British Columbia",
  MB: "Manitoba",
  NB: "New Brunswick",
  NL: "Newfoundland and Labrador",
  NS: "Nova Scotia",
  ON: "Ontario",
  PE: "Prince Edward Island",
  QC: "Quebec",
  SK: "Saskatchewan",
};
