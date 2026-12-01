import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/signage/crypto";
import {
  fetchRoomCalendarView,
  graphDateTimeToIso,
  type GraphCredentials,
} from "@/lib/signage/graph";
import {
  SIGNAGE_EVENT_SELECT,
  SIGNAGE_INTEGRATION_SELECT,
  SIGNAGE_ROOM_SELECT,
  type SignageIntegration,
  type SignageRoom,
} from "@/lib/signage-types";

function syncWindow() {
  const start = new Date(Date.now() - 60 * 60 * 1000);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

function credentialsFromIntegration(row: SignageIntegration): GraphCredentials {
  if (!row.tenant_id.trim() || !row.app_client_id.trim() || !row.client_secret_encrypted.trim()) {
    throw new Error("Microsoft Graph credentials are incomplete.");
  }
  return {
    tenantId: row.tenant_id.trim(),
    clientId: row.app_client_id.trim(),
    clientSecret: decryptSecret(row.client_secret_encrypted),
  };
}

async function syncRoomEvents(
  clientId: string,
  room: SignageRoom,
  creds: GraphCredentials,
  start: Date,
  end: Date
) {
  const admin = createSupabaseServiceClient();
  const events = await fetchRoomCalendarView(creds, room.outlook_upn, start, end);
  const syncedAt = new Date().toISOString();
  const seenIds = new Set<string>();

  for (const event of events) {
    if (!event.id) continue;
    seenIds.add(event.id);
    const isAllDay = Boolean(event.isAllDay);
    const row = {
      client_id: clientId,
      room_id: room.id,
      graph_event_id: event.id,
      subject: event.subject?.trim() || "(No subject)",
      starts_at: graphDateTimeToIso(event.start.dateTime, isAllDay),
      ends_at: graphDateTimeToIso(event.end.dateTime, isAllDay),
      organizer_name:
        event.organizer?.emailAddress?.name?.trim() ||
        event.organizer?.emailAddress?.address?.trim() ||
        "",
      is_all_day: isAllDay,
      is_cancelled: Boolean(event.isCancelled),
      synced_at: syncedAt,
    };

    const { error } = await admin.from("signage_events").upsert(row, {
      onConflict: "room_id,graph_event_id",
    });
    if (error) throw error;
  }

  // Drop cached events in the window that Graph no longer returns.
  const { data: existing, error: existingError } = await admin
    .from("signage_events")
    .select(SIGNAGE_EVENT_SELECT)
    .eq("room_id", room.id)
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString());
  if (existingError) throw existingError;

  const staleIds = (existing ?? [])
    .filter((row) => !seenIds.has(row.graph_event_id))
    .map((row) => row.id);
  if (staleIds.length > 0) {
    const { error } = await admin.from("signage_events").delete().in("id", staleIds);
    if (error) throw error;
  }
}

export async function syncClientSignage(clientId: string): Promise<{ rooms: number }> {
  const admin = createSupabaseServiceClient();
  const { data: integration, error: integrationError } = await admin
    .from("signage_integrations")
    .select(SIGNAGE_INTEGRATION_SELECT)
    .eq("client_id", clientId)
    .maybeSingle();
  if (integrationError) throw integrationError;
  if (!integration) throw new Error("Signage integration is not configured.");

  const creds = credentialsFromIntegration(integration as SignageIntegration);
  const { start, end } = syncWindow();

  const { data: rooms, error: roomsError } = await admin
    .from("signage_rooms")
    .select(SIGNAGE_ROOM_SELECT)
    .eq("client_id", clientId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (roomsError) throw roomsError;

  const list = (rooms ?? []) as SignageRoom[];
  try {
    for (const room of list) {
      await syncRoomEvents(clientId, room, creds, start, end);
    }
    const { error } = await admin
      .from("signage_integrations")
      .update({
        last_sync_at: new Date().toISOString(),
        last_sync_status: "ok",
        last_sync_error: "",
      })
      .eq("client_id", clientId);
    if (error) throw error;
    return { rooms: list.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed";
    await admin
      .from("signage_integrations")
      .update({
        last_sync_at: new Date().toISOString(),
        last_sync_status: "error",
        last_sync_error: message.slice(0, 1000),
      })
      .eq("client_id", clientId);
    throw err;
  }
}

export async function syncAllClientsSignage(): Promise<{ clients: number; errors: string[] }> {
  const admin = createSupabaseServiceClient();
  const { data, error } = await admin
    .from("signage_integrations")
    .select("client_id")
    .neq("tenant_id", "")
    .neq("app_client_id", "")
    .neq("client_secret_encrypted", "");
  if (error) throw error;

  const errors: string[] = [];
  let clients = 0;
  for (const row of data ?? []) {
    try {
      await syncClientSignage(row.client_id);
      clients += 1;
    } catch (err) {
      errors.push(
        `${row.client_id}: ${err instanceof Error ? err.message : "Sync failed"}`
      );
    }
  }
  return { clients, errors };
}
