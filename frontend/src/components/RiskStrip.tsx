import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import type { Checkpoint, RiskLevel } from "../api";
import { riskOf } from "../lib/risk";

interface Stretch {
  risk: RiskLevel;
  from: number;
  to: number;
}

/** The whole road as a bar: the color of each piece is its risk. */
export function RiskStrip({ checkpoints }: { checkpoints: Checkpoint[] }) {
  return (
    <Box sx={{ display: "flex", gap: "2px", height: 12, borderRadius: 1, overflow: "hidden" }}>
      {joinByRisk(checkpoints).map(({ risk, from, to }) => (
        <Tooltip
          key={from}
          title={`Miles ${Math.round(from)} to ${Math.round(to)}: ${riskOf(risk).label}`}
          arrow
        >
          <Box sx={{ flexGrow: to - from, flexBasis: 0, minWidth: 3, bgcolor: riskOf(risk).color }} />
        </Tooltip>
      ))}
    </Box>
  );
}

export function joinByRisk(checkpoints: Checkpoint[]): Stretch[] {
  const stretches: Stretch[] = [];
  let mile = 0;
  for (const { risk, covers_mi } of checkpoints) {
    const last = stretches.at(-1);
    if (last?.risk === risk) last.to += covers_mi;
    else stretches.push({ risk, from: mile, to: mile + covers_mi });
    mile += covers_mi;
  }
  return stretches;
}
