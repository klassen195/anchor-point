import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { hashDeviceToken } from "@/lib/station-supplies/crypto";
import {
  STATION_SUPPLY_DEVICE_SELECT,
  STATION_SUPPLY_ITEM_SELECT,
  STATION_SUPPLY_REQUEST_LINE_SELECT,
  STATION_SUPPLY_REQUEST_SELECT,
  type StationSupplyDeviceRow,
  type StationSupplyItem,
  type StationSupplyKioskNeededLine,
  type StationSupplyKioskPayload,
  type StationSupplyRequest,
  type StationSupplyRequestLine,
} from "@/lib/station-supplies-types";

type DeviceRow = {
  id: string;
  client_id: string;
  location_id: string;
  name: string;
};

async function loadDeviceByToken(token: string): Promise<DeviceRow | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const admin = createSupabaseServiceClient();
  const { data, error } = await admin
    .from("station_supply_devices")
    .select(STATION_SUPPLY_DEVICE_SELECT)
    .eq("token_hash", hashDeviceToken(trimmed))
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as StationSupplyDeviceRow;
  return {
    id: row.id,
    client_id: row.client_id,
    location_id: row.location_id,
    name: row.name,
  };
}

async function loadNeededLinesForLocation(
  admin: ReturnType<typeof createSupabaseServiceClient>,
  locationId: string,
  catalog: StationSupplyItem[]
): Promise<StationSupplyKioskNeededLine[]> {
  const { data: requests, error: requestsError } = await admin
    .from("station_supply_requests")
    .select(STATION_SUPPLY_REQUEST_SELECT)
    .eq("location_id", locationId)
    .eq("status", "open");

  if (requestsError) throw new Error(requestsError.message);
  const openRequests = (requests ?? []) as StationSupplyRequest[];
  if (openRequests.length === 0) return [];

  const { data: lines, error: linesError } = await admin
    .from("station_supply_request_lines")
    .select(STATION_SUPPLY_REQUEST_LINE_SELECT)
    .in(
      "request_id",
      openRequests.map((r) => r.id)
    )
    .order("created_at", { ascending: true });

  if (linesError) throw new Error(linesError.message);

  const unitByItemId = new Map(catalog.map((item) => [item.id, item.unit]));
  const byKey = new Map<string, StationSupplyKioskNeededLine>();

  for (const line of (lines ?? []) as StationSupplyRequestLine[]) {
    const key = line.item_id ?? `barcode:${line.barcode_scanned}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      byKey.set(key, {
        lineId: line.id,
        itemId: line.item_id,
        barcode: line.barcode_scanned,
        name: line.item_name,
        unit: (line.item_id && unitByItemId.get(line.item_id)) || "",
        quantity: line.quantity,
      });
    }
  }

  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function getOrCreateOpenRequest(
  admin: ReturnType<typeof createSupabaseServiceClient>,
  device: DeviceRow
): Promise<string> {
  const { data: existing, error: existingError } = await admin
    .from("station_supply_requests")
    .select("id")
    .eq("location_id", device.location_id)
    .eq("status", "open")
    .order("submitted_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existingError) throw new Error(existingError.message);
  if (existing) return (existing as { id: string }).id;

  const { data: created, error: createError } = await admin
    .from("station_supply_requests")
    .insert({
      client_id: device.client_id,
      location_id: device.location_id,
      device_id: device.id,
      status: "open",
      notes: "",
      submitted_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (createError) throw new Error(createError.message);
  return (created as { id: string }).id;
}

export async function loadStationSupplyKioskByToken(
  token: string
): Promise<StationSupplyKioskPayload | null> {
  const device = await loadDeviceByToken(token);
  if (!device) return null;

  const admin = createSupabaseServiceClient();
  const [{ data: location, error: locationError }, { data: items, error: itemsError }] =
    await Promise.all([
      admin.from("locations").select("id, name").eq("id", device.location_id).maybeSingle(),
      admin
        .from("station_supply_items")
        .select(STATION_SUPPLY_ITEM_SELECT)
        .eq("client_id", device.client_id)
        .eq("is_active", true)
        .order("name", { ascending: true }),
    ]);

  if (locationError) throw new Error(locationError.message);
  if (itemsError) throw new Error(itemsError.message);
  if (!location) return null;

  const catalog = (items ?? []) as StationSupplyItem[];
  const needed = await loadNeededLinesForLocation(admin, device.location_id, catalog);

  return {
    deviceId: device.id,
    deviceName: device.name,
    locationId: device.location_id,
    locationName: (location as { name: string }).name,
    items: catalog.map((item) => ({
      id: item.id,
      name: item.name,
      barcode: item.barcode,
      unit: item.unit,
    })),
    needed,
  };
}

/** Add (or increment) an item on the station's open running needs list. */
export async function addStationSupplyKioskItem(input: {
  token: string;
  itemId: string;
  quantity?: number;
}): Promise<StationSupplyKioskPayload> {
  const device = await loadDeviceByToken(input.token);
  if (!device) throw new Error("Device not found or inactive.");

  const quantity = Math.max(1, Math.floor(Number(input.quantity ?? 1)) || 1);
  const itemId = input.itemId.trim();
  if (!itemId) throw new Error("Item is required.");

  const admin = createSupabaseServiceClient();
  const { data: item, error: itemError } = await admin
    .from("station_supply_items")
    .select(STATION_SUPPLY_ITEM_SELECT)
    .eq("id", itemId)
    .eq("client_id", device.client_id)
    .eq("is_active", true)
    .maybeSingle();

  if (itemError) throw new Error(itemError.message);
  if (!item) throw new Error("That supply is no longer in the catalog.");

  const catalogItem = item as StationSupplyItem;
  const requestId = await getOrCreateOpenRequest(admin, device);

  const { data: existingLine, error: existingLineError } = await admin
    .from("station_supply_request_lines")
    .select(STATION_SUPPLY_REQUEST_LINE_SELECT)
    .eq("request_id", requestId)
    .eq("item_id", catalogItem.id)
    .maybeSingle();

  if (existingLineError) throw new Error(existingLineError.message);

  if (existingLine) {
    const line = existingLine as StationSupplyRequestLine;
    const { error: updateError } = await admin
      .from("station_supply_request_lines")
      .update({ quantity: line.quantity + quantity })
      .eq("id", line.id);
    if (updateError) throw new Error(updateError.message);
  } else {
    const { error: insertError } = await admin.from("station_supply_request_lines").insert({
      client_id: device.client_id,
      request_id: requestId,
      item_id: catalogItem.id,
      barcode_scanned: catalogItem.barcode,
      item_name: catalogItem.name,
      quantity,
    });
    if (insertError) throw new Error(insertError.message);
  }

  // Keep the open request's device pointer current for audit trail.
  await admin
    .from("station_supply_requests")
    .update({ device_id: device.id })
    .eq("id", requestId);

  const payload = await loadStationSupplyKioskByToken(input.token);
  if (!payload) throw new Error("Device not found or inactive.");
  return payload;
}
