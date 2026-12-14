import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { lazy, Suspense, useState } from "react";
import type { Checkpoint, Trip } from "./api";
import { Results } from "./components/Results";
import { Loading, Problem } from "./components/Status";
import { TripForm } from "./components/TripForm";
import { usePlan } from "./hooks/usePlan";

// The map is the heaviest part, so the form does not wait for it.
const TripMap = lazy(() => import("./components/TripMap"));

export default function App() {
  const { trip, plan, error, loading, search } = usePlan();
  const [selected, setSelected] = useState(0);
  const [active, setActive] = useState<Checkpoint | null>(null);

  function start(next: Trip) {
    setSelected(0);
    setActive(null);
    search(next);
  }

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "430px minmax(0, 1fr)" },
        gridTemplateRows: { xs: "65dvh auto", md: "100dvh" },
      }}
    >
      <Stack
        component="aside"
        spacing={1.5}
        sx={{
          p: 2,
          overflowY: { md: "auto" },
          scrollbarWidth: "thin",
          borderRight: 1,
          borderColor: "divider",
        }}
      >
        <header>
          <Typography variant="h1">Weather-Aware Truck Routing</Typography>
          <Typography variant="body2" color="text.secondary">
            Three routes, the weather at each arrival time, and the safest choice for your load.
          </Typography>
        </header>
        <TripForm loading={loading} showExamples={!plan && !loading} onSearch={start} />
        {loading && <Loading />}
        {error && trip && <Problem key={String(error)} error={error} onRetry={() => start(trip)} />}
        {plan && <Results plan={plan} selected={selected} onSelect={setSelected} onActivate={setActive} />}
      </Stack>
      <Box component="main" sx={{ order: { xs: -1, md: 0 }, bgcolor: "#f2f3f0" }}>
        <Suspense>
          <TripMap
            plan={plan}
            load={trip?.load ?? 0}
            selected={selected}
            active={active}
            onSelect={setSelected}
            onActivate={setActive}
          />
        </Suspense>
      </Box>
    </Box>
  );
}
