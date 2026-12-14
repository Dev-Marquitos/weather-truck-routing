import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import type { Checkpoint, Plan } from "../api";
import { clock } from "./format";
import { decodePolyline, project } from "./geo";

/** One line for each piece of road with the same risk. */
export function segmentFeatures(plan: Plan): FeatureCollection<LineString> {
  return collection(
    plan.routes.flatMap((route, number) =>
      route.segments.map(({ risk, path }) => ({
        type: "Feature",
        properties: { route: number, risk },
        geometry: { type: "LineString", coordinates: decodePolyline(path) },
      })),
    ),
  );
}

export function checkpointFeatures(plan: Plan): FeatureCollection<Point> {
  return collection(
    plan.routes.flatMap((route, number) =>
      route.checkpoints.map(({ lon, lat, risk, eta, timezone }, index, all) => ({
        type: "Feature",
        properties: {
          route: number,
          index,
          risk,
          eta: clock(eta, timezone),
          slope: slopeOf(all[Math.max(0, index - 1)], all[Math.min(all.length - 1, index + 1)]),
        },
        geometry: { type: "Point", coordinates: [lon, lat] },
      })),
    ),
  );
}

/**
 * How the road looks on the map at a checkpoint: 0 is "—", 1 is "/", 2 is "|" and 3 is "\\".
 * With this, the map writes the arrival time beside the road and not over it.
 */
export function slopeOf(before: Checkpoint, after: Checkpoint): number {
  const [x1, y1] = project([before.lon, before.lat]);
  const [x2, y2] = project([after.lon, after.lat]);
  const angle = Math.atan2(y1 - y2, x2 - x1); // In the projection, y grows to the south
  return (Math.round(angle / (Math.PI / 4)) + 8) % 4;
}

/** For the label of each route: the checkpoint that is farthest from the other routes. */
export function labelCheckpoints(plan: Plan): Checkpoint[] {
  return plan.routes.map((route) => {
    const others = plan.routes.filter((other) => other !== route).flatMap((other) => other.checkpoints);
    const distance = (point: Checkpoint) =>
      Math.min(...others.map((other) => Math.hypot(point.lat - other.lat, point.lon - other.lon)));
    // Without the ends, because all the routes are together there
    const middle = route.checkpoints.length > 2 ? route.checkpoints.slice(1, -1) : route.checkpoints;
    return middle.reduce((best, point) => (distance(point) > distance(best) ? point : best));
  });
}

function collection<G extends LineString | Point>(features: Feature<G>[]): FeatureCollection<G> {
  return { type: "FeatureCollection", features };
}
