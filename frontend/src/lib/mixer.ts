/**
 * Estimates values between scattered places (Shepard interpolation).
 *
 * Each target takes the nearest places, and the closest ones count more. To find them is
 * slow, so we do it once. Then `mix` can run in each frame of the animation.
 */
export type Mixer = (values: Float32Array, output: Float32Array) => void;

type Point = readonly [x: number, y: number];

const NEIGHBORS = 8;
const SOFTNESS = 0.01;

export function createMixer(targets: Point[], places: Point[]): Mixer {
  const count = Math.min(NEIGHBORS, places.length);
  const neighbors = new Uint16Array(targets.length * count);
  const weights = new Float32Array(targets.length * count);

  targets.forEach(([x, y], target) => {
    const { indexes, distances } = nearest(x, y, places, count + 1);
    // The influence of a place ends where the next place begins, so there are no visible edges.
    const reach = distances[count] ?? distances[count - 1] * 2;
    const own = distances.slice(0, count).map((distance) => {
      const part = reach > 0 ? distance / reach : 0;
      return (1 - part) ** 2 / (part ** 2 + SOFTNESS);
    });
    const total = own.reduce((sum, weight) => sum + weight, 0);
    for (let i = 0; i < count; i++) {
      neighbors[target * count + i] = indexes[i];
      weights[target * count + i] = total > 0 ? own[i] / total : 1 / count;
    }
  });

  return (values, output) => {
    for (let target = 0, i = 0; target < output.length; target++) {
      let sum = 0;
      for (let end = i + count; i < end; i++) sum += values[neighbors[i]] * weights[i];
      output[target] = sum;
    }
  };
}

/** The closest places, in order. It is a small insertion sort, much faster than sorting all. */
function nearest(x: number, y: number, places: Point[], count: number) {
  const indexes: number[] = [];
  const distances: number[] = [];
  for (let i = 0; i < places.length; i++) {
    const distance = (places[i][0] - x) ** 2 + (places[i][1] - y) ** 2;
    if (distances.length === count && distance >= distances[count - 1]) continue;
    let position = distances.length;
    while (position > 0 && distances[position - 1] > distance) position--;
    distances.splice(position, 0, distance);
    indexes.splice(position, 0, i);
    if (distances.length > count) {
      distances.pop();
      indexes.pop();
    }
  }
  return { indexes, distances: distances.map(Math.sqrt) };
}
