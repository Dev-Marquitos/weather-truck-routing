import { useCallback, useRef, useState } from "react";
import { ApiError, fetchPlan, type Plan, type Trip } from "../api";

interface State {
  trip?: Trip;
  plan?: Plan;
  error?: ApiError;
  loading: boolean;
}

/** Asks the server for a plan. A new search cancels the one that is running. */
export function usePlan() {
  const [state, setState] = useState<State>({ loading: false });
  const running = useRef<AbortController>(undefined);

  const search = useCallback(async (trip: Trip) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setState({ trip, loading: true });
    try {
      const plan = await fetchPlan(trip, controller.signal);
      setState({ trip, plan, loading: false });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({
        trip,
        error: error instanceof ApiError ? error : new ApiError(String(error)),
        loading: false,
      });
    }
  }, []);

  return { ...state, search };
}
