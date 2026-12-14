import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { memo } from "react";
import type { Checkpoint, RiskLevel } from "../api";
import { dayAndClock } from "../lib/format";
import { RiskChip } from "./RiskChip";

interface Props {
  checkpoints: Checkpoint[];
  onActivate: (checkpoint: Checkpoint | null) => void;
}

/** It can have hundreds of rows, so `memo` avoids drawing it again when only the map changes. */
export const CheckpointTable = memo(function CheckpointTable({ checkpoints, onActivate }: Props) {
  return (
    <TableContainer
      sx={{ maxHeight: 300, scrollbarWidth: "thin", borderTop: 1, borderColor: "divider" }}
      onMouseLeave={() => onActivate(null)}
    >
      <Table
        size="small"
        stickyHeader
        aria-label="Weather at each checkpoint"
        sx={{
          "& td, & th": { px: { xs: 0.6, sm: 1 }, fontSize: 12 },
          "& tr > :first-of-type": { pl: { sm: 1.75 } },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell align="right">Mile</TableCell>
            <TableCell>ETA</TableCell>
            <TableCell align="right">Wind mph</TableCell>
            <TableCell align="right">Rain in/h</TableCell>
            <TableCell align="right">Snow in/h</TableCell>
            <TableCell>Risk</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {checkpoints.map((checkpoint) => (
            <TableRow
              key={checkpoint.mile}
              hover
              onMouseEnter={() => onActivate(checkpoint)}
              onClick={() => onActivate(checkpoint)}
            >
              <TableCell align="right">{Math.round(checkpoint.mile)}</TableCell>
              <TableCell sx={{ whiteSpace: "nowrap" }}>
                {dayAndClock(checkpoint.eta, checkpoint.timezone)}
              </TableCell>
              <Value value={checkpoint.wind_mph} level={checkpoint.wind_risk} />
              <Value value={checkpoint.rain_in_h.toFixed(2)} level={checkpoint.rain_risk} />
              <Value value={checkpoint.snow_in_h.toFixed(1)} level={checkpoint.snow_risk} />
              <TableCell>
                <RiskChip level={checkpoint.risk} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
});

/** Bold when this condition is a problem. */
function Value({ value, level }: { value: string | number; level: RiskLevel }) {
  return (
    <TableCell align="right" sx={{ fontWeight: level > 0 ? 700 : 400 }}>
      {value}
    </TableCell>
  );
}
