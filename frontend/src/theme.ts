import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    primary: { main: "#0b5563" },
    background: { default: "#f3f6f6" },
    text: { primary: "#14292e", secondary: "#54696e" },
    divider: "#dbe5e6",
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: "'Inter Variable', system-ui, sans-serif",
    h1: { fontSize: "1.25rem", fontWeight: 700, letterSpacing: "-0.01em" },
    h2: { fontSize: "1rem", fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 600 },
  },
});
