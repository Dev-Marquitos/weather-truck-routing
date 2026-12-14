/** Texts for times and distances. Times are Unix seconds and always show the local time of a place. */

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Creating a formatter is slow and there are hundreds of checkpoints, so we keep them. */
function format(seconds: number, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  const key = timeZone + JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { timeZone, ...options });
    formatters.set(key, formatter);
  }
  return formatter.format(seconds * 1000);
}

/** "2:15 PM" */
export const clock = (seconds: number, timeZone: string) =>
  format(seconds, timeZone, { hour: "numeric", minute: "2-digit" });

/** "Tue 2:15 PM CST" */
export const dayAndClock = (seconds: number, timeZone: string) =>
  format(seconds, timeZone, { weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

/** "Tue, Dec 15, 2:15 PM CST" */
export const dateAndClock = (seconds: number, timeZone: string) =>
  format(seconds, timeZone, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

/** "17 h 46 min" */
export function duration(hours: number): string {
  const minutes = Math.round(hours * 60);
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/** "1,005 mi" */
export const miles = (value: number) => `${Math.round(value).toLocaleString("en-US")} mi`;

/** The value for <input type="datetime-local">: tomorrow at 8 AM, which is in the future in every time zone. */
export function tomorrowMorning(now = new Date()): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${day.getFullYear()}-${twoDigits(day.getMonth() + 1)}-${twoDigits(day.getDate())}T08:00`;
}
