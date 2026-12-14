import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import type { ApiError } from "../api";

/** What the server does, and about when it starts. The first search of a trip takes 4 to 10 seconds. */
const STEPS = [
  { after: 0, text: "Looking for three different routes…" },
  { after: 4, text: "Reading the forecast at each checkpoint…" },
  { after: 9, text: "Long trip: a few seconds more…" },
];

export function Loading() {
  const seconds = useSeconds();
  const step = STEPS.findLast((item) => seconds >= item.after)!;
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary" role="status">
        {step.text}
      </Typography>
      <LinearProgress />
      {[0, 1, 2].map((card) => (
        <Skeleton key={card} variant="rounded" height={148} />
      ))}
    </Stack>
  );
}

interface ProblemProps {
  error: ApiError;
  onRetry: () => void;
}

/** Shows the error. If the free service said how long to wait, it tries again alone. */
export function Problem({ error, onRetry }: ProblemProps) {
  const left = error.retryAfter - useSeconds();
  const waits = error.retryAfter > 0;

  useEffect(() => {
    if (waits && left <= 0) onRetry();
  }, [waits, left, onRetry]);

  return (
    <Alert
      severity={waits ? "info" : "error"}
      action={
        <Button color="inherit" size="small" onClick={onRetry} sx={{ whiteSpace: "nowrap" }}>
          Try again
        </Button>
      }
    >
      {error.message}
      {waits && ` The search starts again in ${Math.max(0, left)} s.`}
    </Alert>
  );
}

/** Seconds since the component appeared. */
function useSeconds(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}
