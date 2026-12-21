import { formatDate, formatTime, isoDateLocal } from "@/lib/dates";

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

/** Local calendar day key (`YYYY-MM-DD`) for an event start. */
export function eventDayKey(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return isoDateLocal(dt);
}

/** Agenda day heading relative to `now` (Today / Tomorrow / weekday date). */
export function formatAgendaDayLabel(iso: string, now = new Date()) {
  const day = eventDayKey(iso);
  if (!day) return "Upcoming";
  const today = isoDateLocal(now);
  if (day === today) return "Today";

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (day === isoDateLocal(tomorrow)) return "Tomorrow";

  const dt = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(dt);
}
