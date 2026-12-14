import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import type { RiskLevel } from "../api";
import { LIMITS, RISKS, type WeatherLayer } from "../lib/risk";
import { RiskChip } from "./RiskChip";

const LAYERS: Record<WeatherLayer, string> = { risk: "Overall", wind: "Wind", rain: "Rain", snow: "Snow" };

interface Props {
  layer: WeatherLayer;
  onChange: (layer: WeatherLayer) => void;
}

/** Chooses what the heat map shows, and explains its colors. */
export function Legend({ layer, onChange }: Props) {
  const { unit, values } = LIMITS[layer];
  return (
    <Paper
      elevation={2}
      sx={{ position: "absolute", top: 10, right: 10, left: { xs: 10, sm: "auto" }, px: 1.5, py: 1 }}
    >
      <Stack
        direction="row"
        useFlexGap
        sx={{ flexWrap: "wrap", alignItems: "center", columnGap: { xs: 1.25, sm: 2 }, rowGap: 1 }}
      >
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          aria-label="Weather shown on the map"
          value={layer}
          onChange={(_, value) => value && onChange(value)}
        >
          {Object.entries(LAYERS).map(([value, label]) => (
            <ToggleButton key={value} value={value} sx={{ px: 1.25, py: 0.25 }}>
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {RISKS.map(({ label }, level) => (
          <Box key={label}>
            <Typography variant="caption" component="div" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
              <RiskChip level={level as RiskLevel} />
            </Typography>
            {unit && (
              <Typography variant="caption" component="div" color="text.secondary" sx={{ lineHeight: 1.3 }}>
                {values[level]} {unit}
              </Typography>
            )}
          </Box>
        ))}
      </Stack>
      <Typography
        variant="caption"
        color="text.secondary"
        component="p"
        sx={{ mt: 0.5, display: { xs: "none", sm: "block" } }}
      >
        Roads: risk when the truck arrives. Area around: risk at the time of the slider.
      </Typography>
    </Paper>
  );
}
