import Box from "@mui/material/Box";

/** The number that identifies a route in the cards and on the map. */
export function RouteNumber({ number, selected }: { number: number; selected: boolean }) {
  return (
    <Box
      component="span"
      sx={{
        display: "grid",
        placeItems: "center",
        width: 24,
        height: 24,
        flexShrink: 0,
        borderRadius: "50%",
        fontSize: 13,
        fontWeight: 700,
        border: 2,
        borderColor: "primary.main",
        bgcolor: selected ? "primary.main" : "background.paper",
        color: selected ? "primary.contrastText" : "primary.main",
      }}
    >
      {number}
    </Box>
  );
}
