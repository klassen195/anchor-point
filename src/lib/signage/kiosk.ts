import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { hashDisplayToken } from "@/lib/signage/crypto";
import {
  SIGNAGE_DISPLAY_SELECT,
  SIGNAGE_EVENT_SELECT,
  SIGNAGE_ROOM_SELECT,
  type SignageDisplayRow,
  type SignageEvent,
  type SignageRoom,
} from "@/lib/signage-types";

export type KioskRoomPayload = {
  room: SignageRoom;
  events: SignageEvent[];
};

export type KioskDisplayPublic = Omit<SignageDisplayRow, "token_hash" | "token_encrypted">;

export type KioskPayload = {
  display: KioskDisplayPublic;
  rooms: KioskRoomPayload[];
  generatedAt: string;
};

function roomIdsForDisplay(display: SignageDisplayRow): string[] {
  if (display.kind === "room") {
    return display.room_id ? [display.room_id] : [];
  }
  return display.room_ids ?? [];
}

function publicDisplay(display: SignageDisplayRow): KioskDisplayPublic {
  return {
    id: display.id,
    client_id: display.client_id,
    name: display.name,
    kind: display.kind,
    room_id: display.room_id,
    layout_key: display.layout_key,
    room_ids: display.room_ids,
    site_map_key: display.site_map_key || "training_center",
    is_active: display.is_active,
    created_at: display.created_at,
    updated_at: display.updated_at,
  };
}

export async function loadKioskByToken(token: string): Promise<KioskPayload | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const admin = createSupabaseServiceClient();
  const tokenHash = hashDisplayToken(trimmed);
  const { data: display, error } = await admin
    .from("signage_displays")
    .select(SIGNAGE_DISPLAY_SELECT)
    .eq("token_hash", tokenHash)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw error;
  if (!display) return null;

  const displayRow = display as SignageDisplayRow;
  const ids = roomIdsForDisplay(displayRow);
  if (ids.length === 0) {
    return {
      display: publicDisplay(displayRow),
      rooms: [],
      generatedAt: new Date().toISOString(),
    };
  }

  const windowStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const windowEnd = new Date();
  windowEnd.setDate(windowEnd.getDate() + 1);
  windowEnd.setHours(23, 59, 59, 999);

  const [roomsRes, eventsRes] = await Promise.all([
    admin
      .from("signage_rooms")
      .select(SIGNAGE_ROOM_SELECT)
      .in("id", ids)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    admin
      .from("signage_events")
      .select(SIGNAGE_EVENT_SELECT)
      .in("room_id", ids)
      .eq("is_cancelled", false)
      .lt("starts_at", windowEnd.toISOString())
      .gt("ends_at", windowStart)
      .order("starts_at", { ascending: true }),
  ]);
  if (roomsRes.error) throw roomsRes.error;
  if (eventsRes.error) throw eventsRes.error;

  const rooms = (roomsRes.data ?? []) as SignageRoom[];
  const events = (eventsRes.data ?? []) as SignageEvent[];
  const byRoom = new Map<string, SignageEvent[]>();
  for (const event of events) {
    const list = byRoom.get(event.room_id) ?? [];
    list.push(event);
    byRoom.set(event.room_id, list);
  }

  // Preserve display room_ids order for overview; single room otherwise.
  const ordered =
    displayRow.kind === "overview"
      ? ids
          .map((id) => rooms.find((room) => room.id === id))
          .filter((room): room is SignageRoom => Boolean(room))
      : rooms;

  return {
    display: publicDisplay(displayRow),
    rooms: ordered.map((room) => ({
      room,
      events: byRoom.get(room.id) ?? [],
    })),
    generatedAt: new Date().toISOString(),
  };
}

export function currentAndNextEvents(events: SignageEvent[], now = new Date()) {
  const t = now.getTime();
  const active = events.filter((e) => {
    const start = new Date(e.starts_at).getTime();
    const end = new Date(e.ends_at).getTime();
    return start <= t && end > t;
  });
  const upcoming = events.filter((e) => new Date(e.starts_at).getTime() > t);
  return {
    current: active[0] ?? null,
    next: upcoming[0] ?? null,
    remainingToday: events.filter((e) => {
      const start = new Date(e.starts_at);
      return (
        start.getTime() >= t ||
        (new Date(e.starts_at).getTime() <= t && new Date(e.ends_at).getTime() > t)
      );
    }),
  };
}

export function isRoomBusy(events: SignageEvent[], now = new Date()) {
  const t = now.getTime();
  return events.some((e) => {
    const start = new Date(e.starts_at).getTime();
    const end = new Date(e.ends_at).getTime();
    return start <= t && end > t;
  });
}
