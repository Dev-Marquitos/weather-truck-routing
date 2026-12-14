import { describe, expect, it } from "vitest";
import type { Checkpoint } from "../api";
import { joinByRisk } from "../components/RiskStrip";
import rows from "../data/cities.json";
import { findCities, indexCities } from "./cities";
import { slopeOf } from "./features";
import { clock, dayAndClock, duration, miles, tomorrowMorning } from "./format";

describe("times", () => {
  const moment = Date.UTC(2026, 11, 15, 20, 15) / 1000;

  it("are in the local time of each place", () => {
    expect(clock(moment, "America/Chicago")).toMatch(/^2:15\sPM$/);
    expect(clock(moment, "America/Denver")).toMatch(/^1:15\sPM$/);
    expect(dayAndClock(moment, "America/Chicago")).toMatch(/^Tue,? 2:15\sPM CST$/);
  });

  it("show durations and distances", () => {
    expect(duration(0.5)).toBe("30 min");
    expect(duration(17.83)).toBe("17 h 50 min");
    expect(duration(1.999)).toBe("2 h 00 min");
    expect(miles(1005.4)).toBe("1,005 mi");
  });

  it("propose tomorrow at 8 AM, also at the end of the year", () => {
    expect(tomorrowMorning(new Date(2026, 11, 31, 23, 50))).toBe("2027-01-01T08:00");
  });
});

describe("findCities", () => {
  const cities = indexCities(rows as [string, string, number, number][]);
  const names = (text: string) => findCities(cities, text).map((place) => `${place.name}, ${place.detail}`);

  it("shows the biggest cities first", () => {
    expect(names("dal")[0]).toBe("Dallas, Texas");
  });

  it.each(["Dallas TX", "dallas, texas", "  DALLAS   tx"])("understands the state in %j", (text) => {
    expect(names(text)).toEqual(["Dallas, Texas"]);
  });

  it("ignores accents, dots and the word saint", () => {
    expect(names("saint louis mo")).toEqual(["St. Louis, Missouri"]);
    expect(names("montreal")[0]).toBe("Montréal, Quebec");
  });

  it("finds nothing for an address", () => {
    expect(names("350 5th Ave")).toEqual([]);
    expect(names("")).toEqual([]);
  });
});

describe("joinByRisk", () => {
  it("joins neighbors with the same risk and keeps the miles", () => {
    const checkpoints = [
      { risk: 0, covers_mi: 12.5 },
      { risk: 0, covers_mi: 25 },
      { risk: 2, covers_mi: 25 },
      { risk: 0, covers_mi: 12.5 },
    ] as Checkpoint[];
    expect(joinByRisk(checkpoints)).toEqual([
      { risk: 0, from: 0, to: 37.5 },
      { risk: 2, from: 37.5, to: 62.5 },
      { risk: 0, from: 62.5, to: 75 },
    ]);
  });
});

describe("slopeOf", () => {
  const at = (lon: number, lat: number) => ({ lon, lat }) as Checkpoint;

  it.each([
    ["east", at(1, 0), 0],
    ["west", at(-1, 0), 0],
    ["north east", at(1, 1), 1],
    ["south west", at(-1, -1), 1],
    ["north", at(0, 1), 2],
    ["south", at(0, -1), 2],
    ["north west", at(-1, 1), 3],
    ["south east", at(1, -1), 3],
  ])("knows a road to the %s", (_, next, slope) => {
    expect(slopeOf(at(0, 0), next)).toBe(slope);
  });
});
