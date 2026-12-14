import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Checkpoint, Plan, Route } from "./api";
import App from "./App";

// The map needs WebGL, and these tests are about the form and the results.
vi.mock("./components/TripMap", () => ({ default: () => null }));

const checkpoint = { mile: 0, covers_mi: 100, risk: 0, eta: 0, timezone: "UTC" } as Checkpoint;
const route = (name: string, duration_h: number, miles_by_risk: number[]): Route => ({
  name,
  duration_h,
  distance_mi: 100,
  arrival: 0,
  timezone: "UTC",
  average_risk: 0,
  miles_by_risk,
  segments: [],
  checkpoints: [{ ...checkpoint, wind_mph: 5, gust_mph: 9, rain_in_h: 0, snow_in_h: 0 }],
});
const plan: Plan = {
  departure: 0,
  timezone: "UTC",
  headline: "Take route 1: I-80",
  reasons: ["Route 2 has 45 Severe miles and route 1 has none."],
  routes: [route("I-80", 3, [100, 0, 0, 0, 0]), route("US-30", 2, [55, 0, 0, 45, 0])],
  heatmap: { width_mi: 10, places: [], wind: [], rain: [], snow: [] },
};

const fetchMock = vi.fn();
const answer = (body: unknown, status = 200, headers = {}) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status, headers }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.useRealTimers();
});

const seconds = (value: number) => act(() => vi.advanceTimersByTimeAsync(value * 1000));
const clickExample = () => fireEvent.click(screen.getByText("Chicago → Denver"));

describe("App", () => {
  it("asks for the places before it searches", () => {
    render(<App />);
    fireEvent.click(screen.getByText("Find the safest route"));
    expect(screen.getByText("Choose where the trip starts")).toBeTruthy();
    expect(screen.getByText("Choose where the trip ends")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the trip and shows the recommendation", async () => {
    answer(plan);
    render(<App />);
    clickExample();
    await seconds(0);

    const url = new URL(fetchMock.mock.calls[0][0], "http://localhost");
    expect(url.pathname).toBe("/api/plan");
    expect(url.searchParams.get("origin")).toBe("41.85,-87.65");
    expect(url.searchParams.get("load")).toBe("42000");
    expect(url.searchParams.get("interval")).toBe("25");

    expect(screen.getByText("Take route 1: I-80")).toBeTruthy();
    expect(screen.getByText("Route 2 has 45 Severe miles and route 1 has none.")).toBeTruthy();
    expect(screen.getByText("Recommended")).toBeTruthy();
    expect(screen.getByText("Fastest")).toBeTruthy();
  });

  it("waits and tries again alone when a free service is busy", async () => {
    answer({ detail: "The free weather service needs a pause of 5 seconds." }, 503, { "Retry-After": "5" });
    answer(plan);
    render(<App />);
    clickExample();
    await seconds(0);
    expect(screen.getByText(/needs a pause of 5 seconds/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await seconds(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Take route 1: I-80")).toBeTruthy();
  });

  it("explains an error and lets the user try again", async () => {
    answer({ departure: ["The forecast reaches 14 days from today."] }, 400);
    answer(plan);
    render(<App />);
    clickExample();
    await seconds(0);
    expect(screen.getByText(/The forecast reaches 14 days/)).toBeTruthy();

    fireEvent.click(screen.getByText("Try again"));
    await seconds(0);
    expect(screen.getByText("Take route 1: I-80")).toBeTruthy();
  });
});
