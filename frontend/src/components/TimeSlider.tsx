import Pause from "@mui/icons-material/Pause";
import PlayArrow from "@mui/icons-material/PlayArrow";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Plan } from "../api";
import { dateAndClock, duration } from "../lib/format";

const MARKS = [0, 12, 24, 36, 48].map((hour) => ({ value: hour, label: hour ? `+${hour} h` : "Departure" }));

interface Props {
  plan: Plan;
  hour: number;
  lastHour: number;
  playing: boolean;
  onToggle: () => void;
  onChange: (hour: number) => void;
}

/** Moves the heat map and the trucks through the forecast, from the departure to 48 hours later. */
export function TimeSlider({ plan, hour, lastHour, playing, onToggle, onChange }: Props) {
  const time = dateAndClock(plan.departure + hour * 3600, plan.timezone);
  return (
    <Paper
      elevation={2}
      sx={{
        position: "absolute",
        bottom: { xs: 58, sm: 38 },
        left: 0,
        right: 0,
        mx: "auto",
        width: "min(620px, calc(100% - 20px))",
        px: 1.5,
        pt: 1,
      }}
    >
      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <IconButton color="primary" onClick={onToggle} aria-label={playing ? "Pause" : "Play the forecast"}>
          {playing ? <Pause /> : <PlayArrow />}
        </IconButton>
        <Box sx={{ flex: 1, pr: 2 }}>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              {time}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {hour ? `+${duration(hour)}` : "Departure"}
            </Typography>
          </Stack>
          <Slider
            size="small"
            aria-label="Hours after departure"
            value={hour}
            min={0}
            max={lastHour}
            step={0.25}
            marks={MARKS}
            onChange={(_, value) => onChange(value as number)}
            getAriaValueText={() => time}
            sx={{
              mt: -0.25,
              "& .MuiSlider-thumb": { transition: "none" },
              "& .MuiSlider-track": { transition: "none" },
            }}
          />
        </Box>
      </Stack>
    </Paper>
  );
}
