import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { memo } from "react";
import type { Checkpoint, Plan } from "../api";
import { CheckpointTable } from "./CheckpointTable";
import { RouteCard } from "./RouteCard";

const NO_TRAVEL = 4;

interface Props {
  plan: Plan;
  selected: number;
  onSelect: (route: number) => void;
  onActivate: (checkpoint: Checkpoint | null) => void;
}

/** The recommendation with its reasons, and one card per route. The best route is the first one. */
export const Results = memo(function Results({ plan, selected, onSelect, onActivate }: Props) {
  const blocked = plan.routes[0].miles_by_risk[NO_TRAVEL] > 0;
  const fastest = Math.min(...plan.routes.map((route) => route.duration_h));
  return (
    <>
      <Alert severity={blocked ? "error" : "success"} variant="outlined" sx={{ bgcolor: "background.paper" }}>
        <AlertTitle sx={{ fontWeight: 700 }}>{plan.headline}</AlertTitle>
        <Box component="ul" sx={{ m: 0, pl: 2 }}>
          {plan.reasons.map((reason) => (
            <li key={reason}>
              <Typography variant="body2">{reason}</Typography>
            </li>
          ))}
        </Box>
      </Alert>
      {plan.routes.map((route, i) => (
        <RouteCard
          key={i}
          number={i + 1}
          route={route}
          badge={
            i === 0 ? (
              <Chip size="small" color="primary" label={blocked ? "Lowest risk" : "Recommended"} />
            ) : route.duration_h === fastest ? (
              <Chip size="small" variant="outlined" label="Fastest" />
            ) : undefined
          }
          selected={i === selected}
          onSelect={() => onSelect(i)}
        >
          <CheckpointTable checkpoints={route.checkpoints} onActivate={onActivate} />
        </RouteCard>
      ))}
    </>
  );
});
