import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Place } from "../api";
import { PlaceInput } from "./PlaceInput";

function Field() {
  const [place, setPlace] = useState<Place | null>(null);
  return <PlaceInput label="Origin" value={place} error="" onChange={setPlace} />;
}

const input = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Origin" });

function write(value: string) {
  fireEvent.focus(input());
  fireEvent.change(input(), { target: { value } });
}

afterEach(cleanup);

it("changes the place when the user writes over the old one", async () => {
  render(<Field />);
  write("chicago");
  fireEvent.click(await screen.findByText("Chicago"));
  expect(input().value).toBe("Chicago, Illinois");

  write("dallas tx");
  fireEvent.click(await screen.findByText("Dallas"));
  expect(input().value).toBe("Dallas, Texas");
});

it("asks the server for what is not in the list of cities", async () => {
  const fetchMock = vi.fn(async (_url: string) => {
    const place: Place = { name: "350 5th Ave", detail: "New York, NY 10118", lat: 40.748, lon: -73.985 };
    return new Response(JSON.stringify([place]));
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<Field />);
  write("350 5th ave, new york");
  expect(await screen.findByText("New York, NY 10118")).toBeTruthy();
  expect(fetchMock.mock.calls[0][0]).toContain("/api/places?q=350");
});
