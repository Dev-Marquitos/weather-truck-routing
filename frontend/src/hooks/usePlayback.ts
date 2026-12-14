import { useCallback, useEffect, useState } from "react";

const HOURS_PER_SECOND = 2.5;

/** The hour of the slider. When it plays, the hour advances a little in each frame. */
export function usePlayback(lastHour: number) {
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    let frame = requestAnimationFrame(function advance(now) {
      const elapsed = ((now - previous) / 1000) * HOURS_PER_SECOND;
      previous = now;
      setHour((current) => Math.min(lastHour, current + elapsed));
      frame = requestAnimationFrame(advance);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, lastHour]);

  const finished = hour >= lastHour;
  if (playing && finished) setPlaying(false);

  const toggle = useCallback(() => {
    setPlaying((current) => !current);
    if (finished) setHour(0);
  }, [finished]);

  const moveTo = useCallback((value: number) => {
    setPlaying(false);
    setHour(value);
  }, []);

  return { hour, playing, toggle, moveTo };
}
