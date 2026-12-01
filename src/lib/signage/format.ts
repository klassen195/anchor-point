import { formatDate, formatTime } from "@/lib/dates";

/** Format an ISO datetime as HH:mm local 24-hour. */
export function formatEventTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return formatTime(
    `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`
  );
}

export function formatEventRange(startsAt: string, endsAt: string, isAllDay: boolean) {
  if (isAllDay) return `All day · ${formatDate(startsAt)}`;
  return `${formatEventTime(startsAt)}–${formatEventTime(endsAt)}`;
}

export function formatClockNow(now = new Date()) {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}
