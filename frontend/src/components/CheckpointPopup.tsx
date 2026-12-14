import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Popup } from "@vis.gl/react-maplibre";
import type { Checkpoint, RiskLevel } from "../api";
import { dayAndClock } from "../lib/format";
import { RiskChip } from "./RiskChip";

export function CheckpointPopup({ checkpoint, load }: { checkpoint: Checkpoint; load: number }) {
  const rows: [string, string, RiskLevel][] = [
    ["Wind", `${checkpoint.wind_mph} mph, gusts ${checkpoint.gust_mph}`, checkpoint.wind_risk],
    ["Rain", `${checkpoint.rain_in_h.toFixed(2)} in/h`, checkpoint.rain_risk],
    ["Snow", `${checkpoint.snow_in_h.toFixed(1)} in/h`, checkpoint.snow_risk],
  ];
  return (
    <Popup
      longitude={checkpoint.lon}
      latitude={checkpoint.lat}
      offset={12}
      closeButton={false}
      maxWidth="280px"
    >
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        Mile {Math.round(checkpoint.mile)} · {dayAndClock(checkpoint.eta, checkpoint.timezone)}
      </Typography>
      <Stack component="dl" sx={{ m: 0, mt: 0.5 }}>
        {rows.map(([name, value, level]) => (
          <Stack key={name} direction="row" spacing={1} sx={{ justifyContent: "space-between" }}>
            <Typography component="dt" variant="caption">
              {name}: {value}
            </Typography>
            <Typography component="dd" variant="caption" sx={{ m: 0, fontWeight: 600 }}>
              <RiskChip level={level} />
            </Typography>
          </Stack>
        ))}
      </Stack>
      {checkpoint.load_rule && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
          The load of {load.toLocaleString("en-US")} lb makes this wind more dangerous.
        </Typography>
      )}
    </Popup>
  );
}
