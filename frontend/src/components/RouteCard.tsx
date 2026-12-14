import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import type { RiskLevel, Route } from "../api";
import { dayAndClock, duration, miles } from "../lib/format";
import { RiskChip } from "./RiskChip";
import { RiskStrip } from "./RiskStrip";
import { RouteNumber } from "./RouteNumber";

interface Props {
  number: number;
  route: Route;
  badge?: ReactNode;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}

/** The summary of a route. When it is selected, it also shows `children`. */
export function RouteCard({ number, route, badge, selected, onSelect, children }: Props) {
  return (
    <Card
      variant="outlined"
      sx={{
        borderColor: selected ? "primary.main" : "divider",
        boxShadow: selected ? (theme) => `0 0 0 1px ${theme.palette.primary.main}` : "none",
        flexShrink: 0,
      }}
    >
      <CardActionArea onClick={onSelect} aria-pressed={selected} sx={{ p: 1.75 }}>
        <Stack spacing={1.25}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <RouteNumber number={number} selected={selected} />
            <Typography variant="h2" component="h3" noWrap sx={{ flex: 1 }}>
              {route.name}
            </Typography>
            {badge}
          </Stack>

          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Figure label="Driving time" value={duration(route.duration_h)} />
            <Figure label="Distance" value={miles(route.distance_mi)} />
            <Figure label="Arrival" value={dayAndClock(route.arrival, route.timezone)} />
            <Figure label="Avg. risk" value={`${route.average_risk.toFixed(2)} of 4`} />
          </Stack>

          <RiskStrip checkpoints={route.checkpoints} />

          <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", columnGap: 1.75, rowGap: 0.25 }}>
            {route.miles_by_risk.map((value, level) =>
              value > 0 ? (
                <Typography key={level} variant="caption" color="text.secondary">
                  <RiskChip level={level as RiskLevel} /> {miles(value)}
                </Typography>
              ) : null,
            )}
          </Stack>
        </Stack>
      </CardActionArea>
      {selected && children}
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="div">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Box>
  );
}
