import type { SupabaseClient } from "@supabase/supabase-js";
import {
  STATION_SUPPLY_REQUEST_LINE_SELECT,
  STATION_SUPPLY_REQUEST_SELECT,
  type StationSupplyRequest,
  type StationSupplyRequestLine,
  type StationSupplyStationNeeds,
} from "@/lib/station-supplies-types";

/** Load open needs aggregated per station (one running list each). */
export async function loadOpenStationSupplyNeeds(
  supabase: SupabaseClient
): Promise<StationSupplyStationNeeds[]> {
  const { data: requests, error } = await supabase
    .from("station_supply_requests")
    .select(STATION_SUPPLY_REQUEST_SELECT)
    .eq("status", "open")
    .order("submitted_at", { ascending: true });

  if (error) throw error;
  const rows = (requests ?? []) as StationSupplyRequest[];
  if (rows.length === 0) return [];

  const locationIds = [...new Set(rows.map((r) => r.location_id))];
  const requestIds = rows.map((r) => r.id);

  const [locationsRes, linesRes] = await Promise.all([
    supabase.from("locations").select("id, name").in("id", locationIds),
    supabase
      .from("station_supply_request_lines")
      .select(STATION_SUPPLY_REQUEST_LINE_SELECT)
      .in("request_id", requestIds)
      .order("created_at", { ascending: true }),
  ]);

  if (locationsRes.error) throw locationsRes.error;
  if (linesRes.error) throw linesRes.error;

  const locationNames = new Map(
    ((locationsRes.data ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name])
  );

  const requestIdsByLocation = new Map<string, string[]>();
  const openedAtByLocation = new Map<string, string>();
  for (const request of rows) {
    const ids = requestIdsByLocation.get(request.location_id) ?? [];
    ids.push(request.id);
    requestIdsByLocation.set(request.location_id, ids);
    const existingOpened = openedAtByLocation.get(request.location_id);
    if (!existingOpened || request.submitted_at < existingOpened) {
      openedAtByLocation.set(request.location_id, request.submitted_at);
    }
  }

  const linesByLocation = new Map<
    string,
    Map<string, StationSupplyRequestLine & { quantity: number }>
  >();

  const requestLocation = new Map(rows.map((r) => [r.id, r.location_id]));

  for (const line of (linesRes.data ?? []) as StationSupplyRequestLine[]) {
    const locationId = requestLocation.get(line.request_id);
    if (!locationId) continue;
    const byItem = linesByLocation.get(locationId) ?? new Map();
    const key = line.item_id ?? `barcode:${line.barcode_scanned}`;
    const existing = byItem.get(key);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      byItem.set(key, { ...line, quantity: line.quantity });
    }
    linesByLocation.set(locationId, byItem);
  }

  return locationIds
    .map((locationId) => ({
      location_id: locationId,
      location_name: locationNames.get(locationId) ?? "Unknown station",
      opened_at: openedAtByLocation.get(locationId) ?? "",
      request_ids: requestIdsByLocation.get(locationId) ?? [],
      lines: [...(linesByLocation.get(locationId)?.values() ?? [])].sort((a, b) =>
        a.item_name.localeCompare(b.item_name)
      ),
    }))
    .filter((station) => station.lines.length > 0)
    .sort((a, b) => a.location_name.localeCompare(b.location_name));
}

/** @deprecated Prefer loadOpenStationSupplyNeeds */
export async function loadOpenStationSupplyRequests(supabase: SupabaseClient) {
  return loadOpenStationSupplyNeeds(supabase);
}
