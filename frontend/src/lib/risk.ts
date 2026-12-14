import type { RiskLevel } from "../api";

/** Names and colors of the five levels. The colors are also different for color-blind people. */
export const RISKS = [
  { label: "Low", color: "#179c8c" },
  { label: "Moderate", color: "#f4c534" },
  { label: "High", color: "#ee7a1c" },
  { label: "Severe", color: "#c4232f" },
  { label: "No Travel", color: "#471160" },
] as const;

export const riskOf = (level: RiskLevel) => RISKS[level];

export type WeatherLayer = "risk" | "wind" | "rain" | "snow";

/** What each color means, to show it in the legend. The rules live in the backend (risk.py). */
export const LIMITS: Record<WeatherLayer, { unit: string; values: string[] }> = {
  risk: { unit: "", values: [] },
  wind: { unit: "mph", values: ["<25", "25–34", "35–44", "45–54", "≥55"] },
  rain: { unit: "in/h", values: ["<0.10", "0.10–0.25", "0.25–0.50", "0.50–1.00", ">1.00"] },
  snow: { unit: "in/h", values: ["<0.5", "0.5–1.0", "1.0–2.0", "2.0–3.0", ">3.0"] },
};
