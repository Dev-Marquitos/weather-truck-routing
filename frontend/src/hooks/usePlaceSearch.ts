import { useEffect, useState } from "react";
import { fetchPlaces, type Place } from "../api";
import { findCities, loadCities } from "../lib/cities";

const WAIT_MS = 400;

/** Suggestions for a text: first the cities, and if there is none, the server looks for addresses and towns. */
export function usePlaceSearch(text: string) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function search() {
      const found = findCities(await loadCities(), text);
      if (signal.aborted) return;
      setPlaces(found);
      const askServer = found.length === 0 && text.trim().length >= 4;
      setSearching(askServer);
      if (!askServer) return;
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS)); // The user may be typing
      if (signal.aborted) return;
      const others = await fetchPlaces(text, signal).catch(() => []);
      if (signal.aborted) return;
      setPlaces(others);
      setSearching(false);
    }

    search();
    return () => controller.abort();
  }, [text]);

  return { places, searching };
}
