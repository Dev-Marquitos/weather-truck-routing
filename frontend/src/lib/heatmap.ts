import type { Heatmap } from "../api";
import { boundsOf, project, projectedMile, unproject, type LngLat } from "./geo";
import { createMixer, type Mixer } from "./mixer";
import { RISKS, type WeatherLayer } from "./risk";

const LONG_SIDE_PX = 480;
const FEATHER_STEPS = 12;
const COLORS = createColorTable();

/**
 * Paints the risk along the trip corridor on a canvas that the map shows as an image.
 *
 * The slow work happens once per trip: which pixels are inside the corridor and which
 * forecasts are near each pixel. After that, to draw a moment takes about a millisecond,
 * so the slider and the animation are smooth.
 */
export class HeatmapPainter {
  /** The corners of the image on the map: top left, top right, bottom right, bottom left. */
  readonly corners: [LngLat, LngLat, LngLat, LngLat];
  readonly canvas = document.createElement("canvas");
  private readonly context = this.canvas.getContext("2d", { willReadFrequently: true })!;
  private readonly image: ImageData;
  private readonly pixels: number[] = [];
  private readonly opacity: number[] = [];
  private readonly mix: Mixer;
  private readonly layers: Record<WeatherLayer, number[][]>;
  private readonly placeScores: Float32Array;
  private readonly pixelScores: Float32Array;

  constructor(paths: LngLat[][], heatmap: Heatmap) {
    const [southWest, northEast] = boundsOf(paths);
    const margin = heatmap.width_mi * 1.1 * projectedMile((southWest[1] + northEast[1]) / 2);
    const left = project(southWest)[0] - margin;
    const bottom = project(southWest)[1] + margin;
    const right = project(northEast)[0] + margin;
    const top = project(northEast)[1] - margin;
    this.corners = [
      unproject(left, top),
      unproject(right, top),
      unproject(right, bottom),
      unproject(left, bottom),
    ];

    const scale = LONG_SIDE_PX / Math.max(right - left, bottom - top);
    this.canvas.width = Math.ceil((right - left) * scale);
    this.canvas.height = Math.ceil((bottom - top) * scale);
    this.image = this.context.createImageData(this.canvas.width, this.canvas.height);
    const toPixel = (point: LngLat): [number, number] => {
      const [x, y] = project(point);
      return [(x - left) * scale, (y - top) * scale];
    };

    const mask = this.drawCorridor(
      paths.map((path) => path.map(toPixel)),
      (margin / 1.1) * scale,
    );
    const targets: [number, number][] = [];
    for (let i = 0; i < this.canvas.width * this.canvas.height; i++) {
      if (mask[i * 4 + 3] === 0) continue;
      this.pixels.push(i * 4);
      this.opacity.push(mask[i * 4 + 3] / 255);
      targets.push([i % this.canvas.width, Math.floor(i / this.canvas.width)]);
    }
    this.mix = createMixer(
      targets,
      heatmap.places.map(([lat, lon]) => toPixel([lon, lat])),
    );
    this.placeScores = new Float32Array(heatmap.places.length);
    this.pixelScores = new Float32Array(targets.length);

    const { wind, rain, snow } = heatmap;
    const worst = wind.map((hours, place) =>
      hours.map((score, hour) => Math.max(score, rain[place][hour], snow[place][hour])),
    );
    this.layers = { risk: worst, wind, rain, snow };
  }

  /** `hour` can have decimals: we mix the hour before and the hour after. */
  draw(layer: WeatherLayer, hour: number): void {
    const before = Math.floor(hour);
    const part = hour - before;
    this.layers[layer].forEach((scores, place) => {
      const after = scores[Math.min(before + 1, scores.length - 1)];
      this.placeScores[place] = scores[before] + (after - scores[before]) * part;
    });
    this.mix(this.placeScores, this.pixelScores);

    const { data } = this.image;
    for (let i = 0; i < this.pixels.length; i++) {
      const pixel = this.pixels[i];
      const color = Math.round(this.pixelScores[i]) * 4;
      data[pixel] = COLORS[color];
      data[pixel + 1] = COLORS[color + 1];
      data[pixel + 2] = COLORS[color + 2];
      data[pixel + 3] = COLORS[color + 3] * this.opacity[i];
    }
    this.context.putImageData(this.image, 0, 0);
  }

  /** Draws the roads as very wide lines with soft edges, and returns the pixels. */
  private drawCorridor(paths: [number, number][][], radius: number): Uint8ClampedArray {
    const shape = new Path2D();
    for (const path of paths) path.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    this.context.lineCap = this.context.lineJoin = "round";
    this.context.strokeStyle = `rgba(0, 0, 0, ${1 / FEATHER_STEPS})`;
    this.context.globalCompositeOperation = "lighter"; // Each line adds its opacity
    for (let step = 1; step <= FEATHER_STEPS; step++) {
      this.context.lineWidth = 2 * radius * (0.55 + (0.45 * step) / FEATHER_STEPS);
      this.context.stroke(shape);
    }
    this.context.globalCompositeOperation = "source-over";
    return this.context.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
  }
}

/**
 * The color of each score from 0 to 100. Every 25 points begins a new risk level.
 * The color is flat at the start of a level and then changes softly to the next one, so
 * the zones of the heat map match the colors of the checkpoints.
 */
export function createColorTable(): Uint8ClampedArray {
  const table = new Uint8ClampedArray(101 * 4);
  for (let score = 0; score <= 100; score++) {
    const level = Math.min(4, Math.floor(score / 25));
    const toNext = level < 4 ? Math.max(0, (score % 25) / 25 - 0.6) / 0.4 : 0;
    const opacity = level === 0 ? 0.2 + (0.35 * score) / 25 : 0.75;
    const color = [...rgb(RISKS[level].color), opacity * 255];
    const next = [...rgb(RISKS[Math.min(4, level + 1)].color), 0.75 * 255];
    table.set(
      color.map((value, i) => value + (next[i] - value) * toNext),
      score * 4,
    );
  }
  return table;
}

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}
