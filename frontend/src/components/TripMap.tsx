import LocalShipping from "@mui/icons-material/LocalShipping";
import Place from "@mui/icons-material/Place";
import TripOrigin from "@mui/icons-material/TripOrigin";
import Box from "@mui/material/Box";
import type { Theme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import MapView, {
  AttributionControl,
  Marker,
  NavigationControl,
  ScaleControl,
  type MapLayerMouseEvent,
  type MapRef,
} from "@vis.gl/react-maplibre";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Checkpoint, Plan } from "../api";
import { usePlayback } from "../hooks/usePlayback";
import { boundsOf, createTracker, pathOf } from "../lib/geo";
import type { WeatherLayer } from "../lib/risk";
import { CheckpointPopup } from "./CheckpointPopup";
import { HeatmapLayer } from "./HeatmapLayer";
import { Legend } from "./Legend";
import { CHECKPOINT_LAYER, ROUTE_LAYER, RouteLayers } from "./RouteLayers";
import { TimeSlider } from "./TimeSlider";

setWorkerUrl(workerUrl);

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const PARKS = "park"; // We hide this layer, because its borders look like steps in the heat map
const CREDITS = "Routes: OSRM | Weather: Open-Meteo | Cities: GeoNames";
const UNITED_STATES = { longitude: -96, latitude: 38.5, zoom: 3.6 };
const PADDING = { top: 120, bottom: 130, left: 60, right: 60 };
const PHONE_PADDING = { top: 110, bottom: 170, left: 30, right: 30 };
const LAST_HOUR = 48;

interface Props {
  plan?: Plan;
  load: number;
  selected: number;
  active: Checkpoint | null;
  onSelect: (route: number) => void;
  onActivate: (checkpoint: Checkpoint | null) => void;
}

export default function TripMap({ plan, load, selected, active, onSelect, onActivate }: Props) {
  const map = useRef<MapRef>(null);
  const isPhone = useMediaQuery<Theme>((theme) => theme.breakpoints.down("sm"));
  const [firstLabel, setFirstLabel] = useState<string>();
  const [layer, setLayer] = useState<WeatherLayer>("risk");
  const { hour, playing, toggle, moveTo } = usePlayback(LAST_HOUR);

  const paths = useMemo(() => plan?.routes.map(pathOf) ?? [], [plan]);
  const trackers = useMemo(
    () => plan?.routes.map((route, i) => createTracker(route, paths[i])),
    [plan, paths],
  );

  useEffect(() => {
    if (!paths.length) return;
    moveTo(0);
    map.current?.fitBounds(boundsOf(paths), { padding: isPhone ? PHONE_PADDING : PADDING, duration: 1200 });
  }, [paths, moveTo, isPhone]);

  function showWhatIsUnder(event: MapLayerMouseEvent) {
    const point = event.features?.find((feature) => feature.layer.id === CHECKPOINT_LAYER);
    const { route, index } = point?.properties ?? {};
    onActivate(point && plan ? plan.routes[route].checkpoints[index] : null);
  }

  function click(event: MapLayerMouseEvent) {
    showWhatIsUnder(event);
    const route = event.features?.[0]?.properties.route;
    if (route !== undefined) onSelect(route);
  }

  return (
    <Box sx={{ position: "relative", width: "100%", height: "100%" }}>
      <MapView
        ref={map}
        initialViewState={UNITED_STATES}
        mapStyle={STYLE}
        attributionControl={false}
        dragRotate={false}
        interactiveLayerIds={plan && firstLabel ? [CHECKPOINT_LAYER, ROUTE_LAYER] : []}
        cursor="default"
        onLoad={({ target }) => {
          if (target.getLayer(PARKS)) target.setLayoutProperty(PARKS, "visibility", "none");
          setFirstLabel(firstLabelOf(target.getStyle().layers));
        }}
        onMouseMove={showWhatIsUnder}
        onClick={click}
      >
        {!isPhone && <NavigationControl position="top-left" showCompass={false} />}
        {!isPhone && <ScaleControl unit="imperial" position="bottom-left" />}
        <AttributionControl customAttribution={CREDITS} compact />
        {plan && firstLabel && trackers && (
          <>
            <HeatmapLayer paths={paths} heatmap={plan.heatmap} layer={layer} hour={hour} below={firstLabel} />
            <RouteLayers plan={plan} selected={selected} below={firstLabel} onSelect={onSelect} />
            <Marker longitude={paths[0][0][0]} latitude={paths[0][0][1]}>
              <TripOrigin
                sx={{ color: "text.primary", bgcolor: "white", borderRadius: "50%", display: "block" }}
              />
            </Marker>
            <Marker longitude={paths[0].at(-1)![0]} latitude={paths[0].at(-1)![1]} anchor="bottom">
              <Place sx={{ color: "text.primary", fontSize: 34, display: "block", mb: "-4px" }} />
            </Marker>
            {trackers.map((truckAt, i) => {
              const [longitude, latitude] = truckAt(plan.departure + hour * 3600);
              return (
                <Marker
                  key={i}
                  longitude={longitude}
                  latitude={latitude}
                  style={{ zIndex: i === selected ? 3 : 2 }}
                >
                  <Truck selected={i === selected} />
                </Marker>
              );
            })}
            {active && <CheckpointPopup checkpoint={active} load={load} />}
          </>
        )}
      </MapView>
      {plan && (
        <>
          <Legend layer={layer} onChange={setLayer} />
          <TimeSlider
            plan={plan}
            hour={hour}
            lastHour={LAST_HOUR}
            playing={playing}
            onToggle={toggle}
            onChange={moveTo}
          />
        </>
      )}
    </Box>
  );
}

/** We put our layers below the names of the cities, so the names are always visible. */
function firstLabelOf(layers: { id: string; type: string }[]): string | undefined {
  return layers.find((layer) => layer.type === "symbol")?.id;
}

function Truck({ selected }: { selected: boolean }) {
  return (
    <Box
      sx={{
        display: "grid",
        placeItems: "center",
        width: selected ? 30 : 22,
        height: selected ? 30 : 22,
        borderRadius: "50%",
        border: "2px solid white",
        boxShadow: 2,
        bgcolor: selected ? "primary.main" : "text.secondary",
        color: "white",
        pointerEvents: "none",
      }}
    >
      <LocalShipping sx={{ fontSize: selected ? 17 : 12 }} />
    </Box>
  );
}
