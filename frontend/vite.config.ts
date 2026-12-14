import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 1200 }, // MapLibre is big, but it loads after the form
  test: { environment: "jsdom" },
});
