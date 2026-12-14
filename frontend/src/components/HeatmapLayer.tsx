import { useMap } from "@vis.gl/react-maplibre";
import type { CanvasSource } from "maplibre-gl";
import { useEffect, useMemo } from "react";
import type { Heatmap } from "../api";
import type { LngLat } from "../lib/geo";
import { HeatmapPainter } from "../lib/heatmap";
import type { WeatherLayer } from "../lib/risk";

const ID = "heatmap";

interface Props {
  paths: LngLat[][];
  heatmap: Heatmap;
  layer: WeatherLayer;
  hour: number;
  below: string;
}

/** The heat map is a canvas that the map shows as an image. When the hour changes we only redraw it. */
export function HeatmapLayer({ paths, heatmap, layer, hour, below }: Props) {
  const map = useMap().current!.getMap();
  const painter = useMemo(() => new HeatmapPainter(paths, heatmap), [paths, heatmap]);

  useEffect(() => {
    map.addSource(ID, {
      type: "canvas",
      canvas: painter.canvas,
      coordinates: painter.corners,
      animate: false,
    });
    map.addLayer({ id: ID, source: ID, type: "raster", paint: { "raster-fade-duration": 0 } }, below);
    return () => {
      if (!map.getStyle()) return; // The whole map is gone
      map.removeLayer(ID);
      map.removeSource(ID);
    };
  }, [map, painter, below]);

  useEffect(() => {
    painter.draw(layer, hour);
    const source = map.getSource<CanvasSource>(ID);
    source?.play(); // Copies the canvas to the map...
    source?.pause(); // ...but only once
  }, [map, painter, layer, hour]);

  return null;
}
