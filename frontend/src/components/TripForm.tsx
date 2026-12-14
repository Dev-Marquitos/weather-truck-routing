import SwapVert from "@mui/icons-material/SwapVert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent } from "react";
import type { Place, Trip } from "../api";
import { tomorrowMorning } from "../lib/format";
import { EXAMPLES } from "../lib/examples";
import { PlaceInput } from "./PlaceInput";

const INTERVALS = [10, 25, 50];
const MAX_LOAD_LB = 80_000;

interface Props {
  loading: boolean;
  showExamples: boolean;
  onSearch: (trip: Trip) => void;
}

export function TripForm({ loading, showExamples, onSearch }: Props) {
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  const [departure, setDeparture] = useState(tomorrowMorning);
  const [load, setLoad] = useState("42000");
  const [interval, setInterval] = useState(25);
  const [submitted, setSubmitted] = useState(false);

  const loadIsValid = load !== "" && Number(load) >= 0 && Number(load) <= MAX_LOAD_LB;

  function search(from: Place | null, to: Place | null) {
    setSubmitted(true);
    if (!from || !to || !departure || !loadIsValid) return;
    onSearch({ origin: from, destination: to, departure, load: Number(load), interval });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    search(origin, destination);
  }

  function tryExample(from: Place, to: Place) {
    setOrigin(from);
    setDestination(to);
    search(from, to);
  }

  const missing = (value: unknown, message: string) => (submitted && !value ? message : "");

  return (
    <Stack component="form" spacing={1.5} onSubmit={submit} noValidate>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
        <Stack spacing={1.25} sx={{ flex: 1, minWidth: 0 }}>
          <PlaceInput
            label="Origin"
            value={origin}
            error={missing(origin, "Choose where the trip starts")}
            onChange={setOrigin}
          />
          <PlaceInput
            label="Destination"
            value={destination}
            error={missing(destination, "Choose where the trip ends")}
            onChange={setDestination}
          />
        </Stack>
        <Tooltip title="Swap origin and destination">
          <IconButton
            aria-label="Swap origin and destination"
            onClick={() => {
              setOrigin(destination);
              setDestination(origin);
            }}
          >
            <SwapVert />
          </IconButton>
        </Tooltip>
      </Stack>

      <Stack direction="row" spacing={1.25}>
        <TextField
          label="Departure (origin time)"
          type="datetime-local"
          size="small"
          value={departure}
          error={submitted && !departure}
          onChange={(event) => setDeparture(event.target.value)}
          sx={{ flex: 1.4 }}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="Load weight"
          type="number"
          size="small"
          value={load}
          error={!loadIsValid}
          helperText={loadIsValid ? undefined : "0 to 80,000"}
          onChange={(event) => setLoad(event.target.value)}
          sx={{ flex: 1 }}
          slotProps={{
            input: { endAdornment: <InputAdornment position="end">lb</InputAdornment> },
            htmlInput: { min: 0, max: MAX_LOAD_LB, step: 1000 },
          }}
        />
      </Stack>

      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="body2" color="text.secondary" id="interval-label">
          Check the weather every
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          aria-labelledby="interval-label"
          value={interval}
          onChange={(_, value) => value && setInterval(value)}
        >
          {INTERVALS.map((miles) => (
            <ToggleButton key={miles} value={miles} sx={{ px: 1.75, py: 0.5 }}>
              {miles} mi
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>

      <Button type="submit" variant="contained" size="large" disableElevation loading={loading}>
        Find the safest route
      </Button>

      {showExamples && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", alignItems: "center", gap: 0.75 }}>
          <Typography variant="body2" color="text.secondary">
            Or try:
          </Typography>
          {EXAMPLES.map(([from, to]) => (
            <Chip
              key={from.name}
              size="small"
              variant="outlined"
              label={`${from.name} → ${to.name}`}
              onClick={() => tryExample(from, to)}
            />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
