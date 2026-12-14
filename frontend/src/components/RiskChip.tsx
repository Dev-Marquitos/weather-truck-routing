import Box from "@mui/material/Box";
import type { RiskLevel } from "../api";
import { riskOf } from "../lib/risk";

/** The name of the level next to its color, so nobody depends only on the color. */
export function RiskChip({ level }: { level: RiskLevel }) {
  const { label, color } = riskOf(level);
  return (
    <Box
      component="span"
      sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, whiteSpace: "nowrap" }}
    >
      <Box
        component="span"
        sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: color, flexShrink: 0 }}
      />
      {label}
    </Box>
  );
}
