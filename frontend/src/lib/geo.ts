import type { Route } from "../api";

export type LngLat = [lng: number, lat: number];

/** Decodes the polyline format of Google, with five decimals. */
export function decodePolyline(text: string): LngLat[] {
  const points: LngLat[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = text.charCodeAt(index++) - 63;
      value |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (index < text.length) {
    lat += next();
    lng += next();
    points.push([lng / 1e5, lat / 1e5]);
  }
  return points;
}

/** Position in the Web Mercator projection, from 0 to 1. The map and the heat map use it. */
export function project([lng, lat]: LngLat): [x: number, y: number] {
  const sin = Math.sin((lat * Math.PI) / 180);
  return [lng / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
}

export function unproject(x: number, y: number): LngLat {
  return [(x - 0.5) * 360, (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 360) / Math.PI - 90];
}

const EARTH_MI = 24_901;

/** How much of the projected world is one mile at this latitude. */
export const projectedMile = (lat: number) => 1 / (EARTH_MI * Math.cos((lat * Math.PI) / 180));

/** The whole line of a route. */
export const pathOf = (route: Route) => route.segments.flatMap((segment) => decodePolyline(segment.path));

/**
 * Returns a function that says where the truck is at any moment, if it leaves at the
 * departure time and does not stop. The checkpoints give the mile, and the path the position.
 */
export function createTracker(route: Route, path: LngLat[]): (time: number) => LngLat {
  const etas = route.checkpoints.map((checkpoint) => checkpoint.eta);
  const miles = route.checkpoints.map((checkpoint) => checkpoint.mile);
  const lngs = path.map((point) => point[0]);
  const lats = path.map((point) => point[1]);
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    const [x1, y1] = project(path[i - 1]);
    const [x2, y2] = project(path[i]);
    lengths.push(lengths[i - 1] + Math.hypot(x2 - x1, y2 - y1) / projectedMile(lats[i]));
  }
  // The path on the map is a bit shorter than the road, because it has fewer curves.
  const scale = lengths[lengths.length - 1] / route.distance_mi;
  return (time) => {
    const length = interpolate(time, etas, miles) * scale;
    return [interpolate(length, lengths, lngs), interpolate(length, lengths, lats)];
  };
}

/** The value of y at x, with straight lines between the points. `xs` must grow. */
export function interpolate(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let low = 0;
  let high = xs.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (xs[middle] <= x) low = middle;
    else high = middle;
  }
  return ys[low] + ((ys[high] - ys[low]) * (x - xs[low])) / (xs[high] - xs[low]);
}

export function boundsOf(paths: LngLat[][]): [LngLat, LngLat] {
  const points = paths.flat();
  let [west, south] = points[0];
  let [east, north] = points[0];
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [
    [west, south],
    [east, north],
  ];
}
