import { describe, expect, it } from "vitest";
import type { Checkpoint, Route } from "../api";
import { boundsOf, createTracker, decodePolyline, interpolate, project, unproject } from "./geo";

describe("decodePolyline", () => {
  it("reads the example of the Google documentation", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ]);
  });
});

describe("project", () => {
  it("is the opposite of unproject", () => {
    const [lng, lat] = unproject(...project([-87.65, 41.85]));
    expect(lng).toBeCloseTo(-87.65, 6);
    expect(lat).toBeCloseTo(41.85, 6);
  });
});

describe("interpolate", () => {
  it("follows straight lines and stops at the ends", () => {
    const xs = [0, 10, 20];
    const ys = [0, 100, 0];
    expect([-5, 0, 5, 10, 15, 20, 99].map((x) => interpolate(x, xs, ys))).toEqual([0, 0, 50, 100, 50, 0, 0]);
  });
});

describe("createTracker", () => {
  const checkpoint = (mile: number, eta: number) => ({ mile, eta }) as Checkpoint;
  // One hour for the first 50 miles and two hours for the last 50, because the road is slower.
  const route = {
    distance_mi: 100,
    checkpoints: [checkpoint(0, 0), checkpoint(50, 3600), checkpoint(100, 3 * 3600)],
  } as Route;
  const truckAt = createTracker(route, [
    [-100, 0],
    [-99, 0],
    [-98, 0],
  ]);

  it("uses the arrival times of the checkpoints, not a constant speed", () => {
    expect(truckAt(3600)[0]).toBeCloseTo(-99, 5);
    expect(truckAt(2 * 3600)[0]).toBeCloseTo(-98.5, 5);
  });

  it("waits at the destination after the arrival", () => {
    expect(truckAt(48 * 3600)[0]).toBeCloseTo(-98, 5);
  });
});

describe("boundsOf", () => {
  it("contains all the paths", () => {
    expect(
      boundsOf([
        [
          [-100, 40],
          [-95, 42],
        ],
        [[-101, 41]],
      ]),
    ).toEqual([
      [-101, 40],
      [-95, 42],
    ]);
  });
});
