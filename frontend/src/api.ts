/** The shapes of the API answers and the two calls the app makes. */

export interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

/** 0 Low, 1 Moderate, 2 High, 3 Severe, 4 No Travel */
export type RiskLevel = 0 | 1 | 2 | 3 | 4;

export interface Checkpoint {
  mile: number;
  covers_mi: number;
  lat: number;
  lon: number;
  eta: number;
  timezone: string;
  wind_mph: number;
  gust_mph: number;
  rain_in_h: number;
  snow_in_h: number;
  risk: RiskLevel;
  wind_risk: RiskLevel;
  rain_risk: RiskLevel;
  snow_risk: RiskLevel;
  load_rule: boolean;
}

export interface Route {
  name: string;
  distance_mi: number;
  duration_h: number;
  arrival: number;
  timezone: string;
  average_risk: number;
  miles_by_risk: number[];
  segments: { risk: RiskLevel; path: string }[];
  checkpoints: Checkpoint[];
}

export interface Heatmap {
  width_mi: number;
  places: [lat: number, lon: number][];
  wind: number[][];
  rain: number[][];
  snow: number[][];
}

/** The best route is always the first one. */
export interface Plan {
  departure: number;
  timezone: string;
  headline: string;
  reasons: string[];
  routes: Route[];
  heatmap: Heatmap;
}

export interface Trip {
  origin: Place;
  destination: Place;
  departure: string;
  load: number;
  interval: number;
}

export class ApiError extends Error {
  /** Seconds to wait before another try, when the server says so. */
  retryAfter: number;

  constructor(message: string, retryAfter = 0) {
    super(message);
    this.retryAfter = retryAfter;
  }
}

export function fetchPlan(trip: Trip, signal: AbortSignal): Promise<Plan> {
  const params = {
    origin: `${trip.origin.lat},${trip.origin.lon}`,
    destination: `${trip.destination.lat},${trip.destination.lon}`,
    departure: trip.departure,
    load: String(trip.load),
    interval: String(trip.interval),
  };
  return get(`/api/plan?${new URLSearchParams(params)}`, signal);
}

export function fetchPlaces(text: string, signal: AbortSignal): Promise<Place[]> {
  return get(`/api/places?${new URLSearchParams({ q: text })}`, signal);
}

async function get<T>(url: string, signal: AbortSignal): Promise<T> {
  let reply: Response;
  try {
    reply = await fetch(url, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError("There is no connection with the server. Check your internet and try again.");
  }
  if (reply.ok) return reply.json();
  const body = await reply.json().catch(() => ({}));
  throw new ApiError(errorText(body), Number(reply.headers.get("Retry-After")));
}

/** The API answers {"detail": "..."} or {"departure": ["..."]}. */
function errorText(body: Record<string, string | string[]>): string {
  const [field, value] = Object.entries(body)[0] ?? [];
  if (!value) return "Something went wrong in the server. Try again in a moment.";
  const message = [value].flat().join(" ");
  return field === "detail" ? message : `${field[0].toUpperCase()}${field.slice(1)}: ${message}`;
}
