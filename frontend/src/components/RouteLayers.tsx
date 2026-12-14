import Box from "@mui/material/Box";
import { Layer, Marker, Source } from "@vis.gl/react-maplibre";
import type { ExpressionSpecification } from "maplibre-gl";
import { memo, useMemo } from "react";
import type { Plan } from "../api";
import { checkpointFeatures, labelCheckpoints, segmentFeatures } from "../lib/features";
import { duration } from "../lib/format";
import { RISKS } from "../lib/risk";

export const ROUTE_LAYER = "route-touch";
export const CHECKPOINT_LAYER = "checkpoints";

const RISK_COLOR = [
  "match",
  ["get", "risk"],
  ...RISKS.flatMap(({ color }, level) => [level, color]),
  "#999",
] as unknown as ExpressionSpecification;

/** Where to write the arrival time, for each slope of the road. The second place is for when the first is full. */
const BESIDE_THE_ROAD = [
  "match",
  ["get", "slope"],
  0, // —
  ["literal", ["top", [0, 0.8], "bottom", [0, -0.8]]],
  1, // /
  ["literal", ["top-left", [0.6, 0.4], "bottom-right", [-0.6, -0.4]]],
  2, // |
  ["literal", ["left", [0.9, 0], "right", [-0.9, 0]]],
  ["literal", ["bottom-left", [0.6, -0.4], "top-right", [-0.6, 0.4]]],
] as unknown as ExpressionSpecification;

interface Props {
  plan: Plan;
  selected: number;
  below: string;
  onSelect: (route: number) => void;
}

/** The three roads painted with their risk, the checkpoints with their ETA, and one label per route. */
export const RouteLayers = memo(function RouteLayers({ plan, selected, below, onSelect }: Props) {
  const segments = useMemo(() => segmentFeatures(plan), [plan]);
  const checkpoints = useMemo(() => checkpointFeatures(plan), [plan]);
  const labels = useMemo(() => labelCheckpoints(plan), [plan]);

  /** One value for the selected route and another for the rest. */
  const when = <T extends string | number>(yes: T, no: T): ExpressionSpecification => [
    "case",
    ["==", ["get", "route"], selected],
    yes,
    no,
  ];
  const onTop = { "line-sort-key": when(1, 0), "line-cap": "round", "line-join": "round" } as const;

  return (
    <>
      <Source id="segments" type="geojson" data={segments}>
        <Layer
          id="route-border"
          type="line"
          beforeId={below}
          layout={onTop}
          paint={{ "line-color": when("#14292e", "#ffffff"), "line-width": when(8, 6) }}
        />
        <Layer
          id="route-color"
          type="line"
          beforeId={below}
          layout={{ ...onTop, "line-cap": "butt" }}
          paint={{ "line-color": RISK_COLOR, "line-width": when(5, 3.5), "line-opacity": when(1, 0.85) }}
        />
        <Layer
          id={ROUTE_LAYER}
          type="line"
          beforeId={below}
          paint={{ "line-color": "#000", "line-opacity": 0, "line-width": 18 }}
        />
      </Source>
      <Source id="checkpoints" type="geojson" data={checkpoints}>
        <Layer
          id={CHECKPOINT_LAYER}
          type="circle"
          layout={{ "circle-sort-key": when(1, 0) }}
          paint={{
            "circle-color": RISK_COLOR,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, when(3.5, 1.5), 8, when(7, 4)],
            "circle-stroke-color": when("#14292e", "#ffffff"),
            "circle-stroke-width": when(1.5, 1),
          }}
        />
        <Layer
          id="checkpoint-eta"
          type="symbol"
          filter={["==", ["get", "route"], selected]}
          layout={{
            "text-field": ["get", "eta"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "text-variable-anchor-offset": BESIDE_THE_ROAD,
            "text-padding": 4,
          }}
          paint={{ "text-color": "#14292e", "text-halo-color": "#ffffff", "text-halo-width": 1.5 }}
        />
      </Source>
      {labels.map((point, route) => (
        <Marker
          key={route}
          longitude={point.lon}
          latitude={point.lat}
          anchor="bottom"
          offset={[0, -10]}
          style={{ zIndex: route === selected ? 1 : 0 }}
        >
          <Box
            component="button"
            type="button"
            onClick={() => onSelect(route)}
            sx={{
              border: 1,
              borderColor: "primary.main",
              borderRadius: 4,
              px: 1,
              py: 0.25,
              font: "inherit",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: 1,
              bgcolor: route === selected ? "primary.main" : "background.paper",
              color: route === selected ? "primary.contrastText" : "primary.main",
            }}
          >
            {route + 1} · {duration(plan.routes[route].duration_h)}
          </Box>
        </Marker>
      ))}
    </>
  );
});
