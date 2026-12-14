import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { Place } from "../api";
import { usePlaceSearch } from "../hooks/usePlaceSearch";
import { loadCities } from "../lib/cities";

interface Props {
  label: string;
  value: Place | null;
  error: string;
  onChange: (place: Place | null) => void;
}

const labelOf = (place: Place) => `${place.name}, ${place.detail}`;

export function PlaceInput({ label, value, error, onChange }: Props) {
  const [text, setText] = useState("");
  // With a place already chosen, the user can write another one over it
  const query = value && text === labelOf(value) ? "" : text;
  const { places, searching } = usePlaceSearch(query);

  return (
    <Autocomplete
      fullWidth
      size="small"
      value={value}
      options={value ? [value, ...places] : places}
      filterSelectedOptions
      loading={searching}
      loadingText="Searching…"
      noOptionsText={
        query
          ? "No places found. For an address, write the street and the city."
          : "Type a city or a full address"
      }
      getOptionLabel={labelOf}
      getOptionKey={(place) => `${place.lat},${place.lon}`}
      isOptionEqualToValue={(a, b) => a.lat === b.lat && a.lon === b.lon}
      filterOptions={(options) => options} // They are already filtered
      autoHighlight
      onFocus={loadCities}
      onInputChange={(_, next) => setText(next)}
      onChange={(_, place) => onChange(place)}
      renderOption={({ key, ...props }, place) => (
        <Box component="li" key={key} {...props}>
          <Typography variant="body2">
            <strong>{place.name}</strong>{" "}
            <Box component="span" sx={{ color: "text.secondary" }}>
              {place.detail}
            </Box>
          </Typography>
        </Box>
      )}
      renderInput={(params) => (
        <TextField {...params} label={label} error={Boolean(error)} helperText={error || undefined} />
      )}
    />
  );
}
