import { describe, expect, it } from "vitest";
import { createColorTable } from "./heatmap";
import { createMixer } from "./mixer";

function mix(targets: [number, number][], places: [number, number][], values: number[]): number[] {
  const output = new Float32Array(targets.length);
  createMixer(targets, places)(new Float32Array(values), output);
  return [...output];
}

describe("createMixer", () => {
  /** A grid of 7 x 7 places, one every 100 pixels. Number 24 is the center, at (300, 300). */
  const places = Array.from({ length: 49 }, (_, i): [number, number] => [
    (i % 7) * 100,
    Math.floor(i / 7) * 100,
  ]);
  const center = 24;

  it("keeps the value of the forecast at its own place", () => {
    const values = places.map((_, i) => (i === center ? 80 : 0));
    const [here, half, next] = mix(
      [
        [300, 300],
        [350, 300],
        [400, 300],
      ],
      places,
      values,
    );
    expect(here).toBeGreaterThan(79);
    expect(half).toBeGreaterThan(30);
    expect(half).toBeLessThan(40);
    expect(next).toBeLessThan(1);
  });

  it("gives the same value everywhere when all the places agree", () => {
    const values = mix(
      [
        [0, 0],
        [155, 230],
        [690, -80],
      ],
      places,
      places.map(() => 40),
    );
    for (const value of values) expect(value).toBeCloseTo(40, 3);
  });

  it("is continuous: a small step never gives a big change", () => {
    const targets = Array.from({ length: 600 }, (_, x): [number, number] => [x, 210]);
    const values = mix(
      targets,
      places,
      places.map((_, i) => (i % 2) * 100),
    );
    const steps = values.slice(1).map((value, i) => Math.abs(value - values[i]));
    expect(Math.max(...steps)).toBeLessThan(5);
  });

  it("works with very few places", () => {
    expect(mix([[10, 10]], [[0, 0]], [25])[0]).toBeCloseTo(25);
  });
});

describe("createColorTable", () => {
  const table = createColorTable();
  const color = (score: number) => [...table.slice(score * 4, score * 4 + 3)];

  it("uses the color of the risk level exactly where the level begins", () => {
    expect(color(0)).toEqual([0x17, 0x9c, 0x8c]);
    expect(color(25)).toEqual([0xf4, 0xc5, 0x34]);
    expect(color(50)).toEqual([0xee, 0x7a, 0x1c]);
    expect(color(75)).toEqual([0xc4, 0x23, 0x2f]);
    expect(color(100)).toEqual([0x47, 0x11, 0x60]);
  });

  it("shows calm weather almost transparent", () => {
    expect(table[3]).toBeLessThan(table[25 * 4 + 3] / 2);
  });
});
