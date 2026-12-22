"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SiteMapHotspot } from "@/lib/signage/site-map-hotspots";
import type { KioskPayload, KioskRoomPayload } from "@/lib/signage/kiosk";
import { currentAndNextEvents, isRoomBusy } from "@/lib/signage/kiosk";
import {
  eventDayKey,
  formatAgendaDayLabel,
  formatClockNow,
  formatEventRange,
} from "@/lib/signage/format";
import { matchSiteMapHotspotId, SITE_MAP_HOTSPOTS } from "@/lib/signage/site-map-hotspots";
import {
  signageSiteMapByKey,
  type SignageEvent,
  type SignageSiteMapKey,
} from "@/lib/signage-types";
import { cn } from "@/lib/cn";
import { isoDateLocal } from "@/lib/dates";

const POLL_MS = 45_000;

export function SignageKiosk({
  token,
  initial,
}: {
  token: string;
  initial: KioskPayload;
}) {
  const [payload, setPayload] = useState(initial);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/signage/kiosk/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as KioskPayload;
        if (!cancelled) setPayload(json);
      } catch {
        // Keep showing last good frame on network blips.
      }
    };
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [token]);

  const layout = payload.display.layout_key;

  return (
    <div className="min-h-screen bg-[#0b1220] text-[#e8eef8]">
      {layout === "door_status" || layout === "door_agenda" ? (
        <DoorLayout payload={payload} now={now} agenda={layout === "door_agenda"} />
      ) : layout === "campus_agenda" ? (
        <CampusAgenda payload={payload} now={now} />
      ) : (
        <CampusGrid payload={payload} now={now} />
      )}
    </div>
  );
}

function Clock({ now }: { now: Date }) {
  return (
    <div className="font-mono text-4xl tracking-tight tabular-nums md:text-5xl">
      {formatClockNow(now)}
    </div>
  );
}

function DoorLayout({
  payload,
  now,
  agenda,
}: {
  payload: KioskPayload;
  now: Date;
  agenda: boolean;
}) {
  const entry = payload.rooms[0];
  if (!entry) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
        <p className="text-2xl text-white/60">No room linked</p>
        <Clock now={now} />
      </div>
    );
  }

  const busy = isRoomBusy(entry.events, now);
  const { current, next, remainingToday } = currentAndNextEvents(entry.events, now);
  const doorAgendaItems = remainingToday.slice(0, 8);
  const doorEmptyToday = agendaNeedsEmptyToday(doorAgendaItems, now);

  return (
    <div className="flex min-h-screen flex-col">
      <div
        className={cn(
          "px-8 py-6 md:px-12",
          busy ? "bg-rose-700" : "bg-emerald-700"
        )}
      >
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/80">
              {busy ? "In use" : "Available"}
            </p>
            <h1 className="mt-2 text-4xl font-semibold leading-tight md:text-6xl">
              {entry.room.name}
            </h1>
          </div>
          <Clock now={now} />
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-10 px-8 py-10 md:px-12">
        <section>
          <p className="mb-2 text-sm uppercase tracking-[0.18em] text-white/45">Now</p>
          {current ? (
            <div>
              <p className="text-3xl font-medium md:text-5xl">{current.subject}</p>
              <p className="mt-3 text-xl text-white/70 md:text-2xl">
                {formatEventRange(current.starts_at, current.ends_at, current.is_all_day)}
                {current.organizer_name ? ` · ${current.organizer_name}` : ""}
              </p>
            </div>
          ) : (
            <p className="text-3xl text-white/55 md:text-4xl">No meeting in progress</p>
          )}
        </section>

        {!agenda ? (
          <section className="border-t border-white/10 pt-8">
            <p className="mb-2 text-sm uppercase tracking-[0.18em] text-white/45">Next</p>
            {next ? (
              <div>
                <p className="text-2xl md:text-3xl">{next.subject}</p>
                <p className="mt-2 text-lg text-white/65 md:text-xl">
                  {formatEventRange(next.starts_at, next.ends_at, next.is_all_day)}
                </p>
              </div>
            ) : (
              <p className="text-xl text-white/45">Nothing else scheduled</p>
            )}
          </section>
        ) : (
          <section className="border-t border-white/10 pt-8">
            <ul className="space-y-4">
              {doorAgendaItems.length === 0 ? (
                <li className="text-xl text-white/45">No remaining meetings</li>
              ) : (
                <>
                  {doorEmptyToday ? (
                    <li>
                      <AgendaDayDivider label="Today" first />
                      <p className="text-xl text-white/45">Nothing scheduled</p>
                    </li>
                  ) : null}
                  {doorAgendaItems.map((event, index, list) => {
                    const dayKey = eventDayKey(event.starts_at);
                    const prevDayKey = index > 0 ? eventDayKey(list[index - 1]!.starts_at) : null;
                    const showDayBreak = index === 0 || dayKey !== prevDayKey;
                    return (
                      <li key={event.id}>
                        {showDayBreak ? (
                          <AgendaDayDivider
                            label={formatAgendaDayLabel(event.starts_at, now)}
                            first={index === 0 && !doorEmptyToday}
                          />
                        ) : null}
                        <div className="flex flex-col gap-1 border-b border-white/8 pb-3">
                          <span className="text-lg text-white/55">
                            {formatEventRange(event.starts_at, event.ends_at, event.is_all_day)}
                          </span>
                          <span className="text-2xl">{event.subject}</span>
                        </div>
                      </li>
                    );
                  })}
                </>
              )}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

const GUEST_WIFI = {
  network: "KCFR-guest",
  password: "firesafe",
} as const;

const BUSY_ROOM_RED = { r: 190, g: 18, b: 60 } as const;
const LABEL_LUMA_MIN = 185;

function SiteMapBusyCanvas({
  src,
  hotspots,
  busyKey,
}: {
  src: string;
  hotspots: SiteMapHotspot[];
  busyKey: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = canvas?.parentElement?.querySelector("img");
    if (!canvas || !img) return;

    const busyIds = new Set(busyKey.split(",").filter(Boolean));
    let cancelled = false;

    const paint = () => {
      if (cancelled || !img.naturalWidth || !img.clientWidth) return;
      const displayW = img.clientWidth;
      const displayH = img.clientHeight;
      canvas.width = displayW;
      canvas.height = displayH;

      const source = document.createElement("canvas");
      source.width = img.naturalWidth;
      source.height = img.naturalHeight;
      const sourceCtx = source.getContext("2d");
      const ctx = canvas.getContext("2d");
      if (!sourceCtx || !ctx) return;
      sourceCtx.drawImage(img, 0, 0);
      const pixels = sourceCtx.getImageData(0, 0, source.width, source.height).data;

      ctx.clearRect(0, 0, displayW, displayH);
      const overlay = ctx.createImageData(displayW, displayH);
      const out = overlay.data;

      for (const hotspot of hotspots) {
        if (!busyIds.has(hotspot.id)) continue;
        const x0 = Math.max(0, Math.floor((hotspot.left / 100) * displayW));
        const y0 = Math.max(0, Math.floor((hotspot.top / 100) * displayH));
        const x1 = Math.min(displayW, Math.ceil(((hotspot.left + hotspot.width) / 100) * displayW));
        const y1 = Math.min(displayH, Math.ceil(((hotspot.top + hotspot.height) / 100) * displayH));
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const sx = Math.min(source.width - 1, Math.floor((x / displayW) * source.width));
            const sy = Math.min(source.height - 1, Math.floor((y / displayH) * source.height));
            const si = (sy * source.width + sx) * 4;
            const luma =
              0.2126 * pixels[si]! + 0.7152 * pixels[si + 1]! + 0.0722 * pixels[si + 2]!;
            if (luma >= LABEL_LUMA_MIN) continue;
            const oi = (y * displayW + x) * 4;
            out[oi] = BUSY_ROOM_RED.r;
            out[oi + 1] = BUSY_ROOM_RED.g;
            out[oi + 2] = BUSY_ROOM_RED.b;
            out[oi + 3] = 255;
          }
        }
      }

      ctx.putImageData(overlay, 0, 0);
    };

    const onLoad = () => paint();
    if (img.complete) paint();
    else img.addEventListener("load", onLoad);
    const observer = new ResizeObserver(paint);
    observer.observe(img);
    return () => {
      cancelled = true;
      img.removeEventListener("load", onLoad);
      observer.disconnect();
    };
  }, [src, hotspots, busyKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

function CampusShell({
  eyebrow,
  title,
  now,
  siteMapKey,
  rooms,
  children,
}: {
  eyebrow?: string;
  title: string;
  now: Date;
  siteMapKey?: SignageSiteMapKey | null;
  rooms: KioskRoomPayload[];
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col px-6 py-6 md:px-10 md:py-8">
      <header className="mb-6 flex items-end justify-between gap-4 md:mb-8">
        <div>
          {eyebrow ? (
            <p className="text-sm uppercase tracking-[0.2em] text-white/45">{eyebrow}</p>
          ) : null}
          <h1
            className={cn(
              "text-3xl font-semibold md:text-5xl",
              eyebrow ? "mt-1" : null
            )}
          >
            {title}
          </h1>
        </div>
        <Clock now={now} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-5 lg:flex-row">
        <div className="min-w-0 flex-1">{children}</div>
        <CampusSidePanel siteMapKey={siteMapKey} rooms={rooms} now={now} />
      </div>
    </div>
  );
}

function CampusSidePanel({
  siteMapKey,
  rooms,
  now,
}: {
  siteMapKey?: SignageSiteMapKey | null;
  rooms: KioskRoomPayload[];
  now: Date;
}) {
  const siteMap = signageSiteMapByKey(siteMapKey);
  const hotspots = SITE_MAP_HOTSPOTS[siteMap.key] ?? [];
  const busyHotspotIds = new Set<string>();
  for (const { room, events } of rooms) {
    if (!isRoomBusy(events, now)) continue;
    const hotspotId = matchSiteMapHotspotId(room.name, room.outlook_upn);
    if (hotspotId) busyHotspotIds.add(hotspotId);
  }
  const busyKey = [...busyHotspotIds].sort().join(",");

  return (
    <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-[22rem] xl:w-[26rem]">
      <div className="flex min-h-0 flex-[1.35] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white p-3">
        <div className="relative inline-block max-h-[32rem] max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={siteMap.src}
            alt={`${siteMap.label} site map`}
            className="block h-auto max-h-[32rem] w-full object-contain"
          />
          <SiteMapBusyCanvas src={siteMap.src} hotspots={hotspots} busyKey={busyKey} />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/45">
          Guest Wi‑Fi
        </p>
        <dl className="mt-4 space-y-4">
          <div>
            <dt className="text-sm text-white/45">Network</dt>
            <dd className="mt-1 font-mono text-2xl tracking-tight text-white">{GUEST_WIFI.network}</dd>
          </div>
          <div>
            <dt className="text-sm text-white/45">Password</dt>
            <dd className="mt-1 font-mono text-2xl tracking-tight text-white">{GUEST_WIFI.password}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}

function CampusGrid({ payload, now }: { payload: KioskPayload; now: Date }) {
  return (
    <CampusShell
      eyebrow="Campus rooms"
      title={payload.display.name}
      now={now}
      siteMapKey={payload.display.site_map_key}
      rooms={payload.rooms}
    >
      <div className="grid h-full gap-4 sm:grid-cols-2">
        {payload.rooms.length === 0 ? (
          <p className="text-xl text-white/45">No rooms on this board</p>
        ) : (
          payload.rooms.map(({ room, events }) => {
            const busy = isRoomBusy(events, now);
            const { current } = currentAndNextEvents(events, now);
            return (
              <div
                key={room.id}
                className={cn(
                  "flex flex-col justify-between border-l-4 px-5 py-5",
                  busy
                    ? "border-rose-500 bg-white/5"
                    : "border-emerald-500 bg-white/[0.03]"
                )}
              >
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/50">
                    {busy ? "In use" : "Available"}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold md:text-3xl">{room.name}</h2>
                </div>
                <div className="mt-6">
                  {current ? (
                    <>
                      <p className="text-lg md:text-xl">{current.subject}</p>
                      <p className="mt-1 text-sm text-white/55">
                        {formatEventRange(current.starts_at, current.ends_at, current.is_all_day)}
                      </p>
                    </>
                  ) : (
                    <p className="text-white/40">Free</p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </CampusShell>
  );
}

function AgendaDayDivider({ label, first = false }: { label: string; first?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center gap-4",
        first ? "mb-4" : "mb-4 mt-8 border-t border-white/20 pt-6"
      )}
    >
      <p className="shrink-0 text-sm font-semibold uppercase tracking-[0.18em] text-white/70">
        {label}
      </p>
      {!first ? <div className="h-px flex-1 bg-white/15" aria-hidden /> : null}
    </div>
  );
}

/** True when upcoming items start after today (so we should show an empty Today block). */
function agendaNeedsEmptyToday(events: Pick<SignageEvent, "starts_at">[], now: Date) {
  if (events.length === 0) return false;
  const firstDay = eventDayKey(events[0]!.starts_at);
  return Boolean(firstDay) && firstDay !== isoDateLocal(now);
}

function CampusAgenda({ payload, now }: { payload: KioskPayload; now: Date }) {
  const roomName = new Map(payload.rooms.map(({ room }) => [room.id, room.name]));
  const items = payload.rooms
    .flatMap(({ events }) => events)
    .filter((event) => new Date(event.ends_at).getTime() > now.getTime())
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
    .slice(0, 16);
  const emptyTodayShown = agendaNeedsEmptyToday(items, now);

  return (
    <CampusShell
      title={payload.display.name}
      now={now}
      siteMapKey={payload.display.site_map_key}
      rooms={payload.rooms}
    >
      <ul className="space-y-3">
        {items.length === 0 ? (
          <li className="text-2xl text-white/45">No upcoming events</li>
        ) : (
          <>
            {emptyTodayShown ? (
              <li>
                <AgendaDayDivider label="Today" first />
                <p className="text-2xl text-white/45">Nothing scheduled</p>
              </li>
            ) : null}
            {items.map((event, index, list) => {
              const dayKey = eventDayKey(event.starts_at);
              const prevDayKey = index > 0 ? eventDayKey(list[index - 1]!.starts_at) : null;
              const showDayBreak = index === 0 || dayKey !== prevDayKey;
              return (
                <li key={event.id}>
                  {showDayBreak ? (
                    <AgendaDayDivider
                      label={formatAgendaDayLabel(event.starts_at, now)}
                      first={index === 0 && !emptyTodayShown}
                    />
                  ) : null}
                  <div className="grid gap-2 border-b border-white/10 py-4 md:grid-cols-[11rem_1fr_12rem]">
                    <span className="font-mono text-lg text-white/60">
                      {formatEventRange(event.starts_at, event.ends_at, event.is_all_day)}
                    </span>
                    <span className="text-2xl">{event.subject}</span>
                    <span className="text-lg text-white/55 md:text-right">
                      {roomName.get(event.room_id) ?? "Room"}
                    </span>
                  </div>
                </li>
              );
            })}
          </>
        )}
      </ul>
    </CampusShell>
  );
}
