"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { assertCapability } from "@/lib/capability-access";
import { getAuthContext } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingStationSuppliesTables, supabaseErrorMessage } from "@/lib/supabase/errors";
import {
  createDeviceToken,
  createSupplyItemBarcode,
  decryptDeviceToken,
  encryptDeviceToken,
  hashDeviceToken,
  normalizeDeviceToken,
  stationSupplyKioskPath,
} from "@/lib/station-supplies/crypto";
import {
  STATION_SUPPLY_DEVICE_SELECT,
  STATION_SUPPLY_ITEM_SELECT,
  STATION_SUPPLY_REQUEST_SELECT,
  toPublicStationSupplyDevice,
  type StationSupplyDevice,
  type StationSupplyDeviceRow,
  type StationSupplyItem,
  type StationSupplyRequest,
} from "@/lib/station-supplies-types";

function throwIfMissing(error: { code?: string; message: string } | null) {
  if (isMissingStationSuppliesTables(error)) {
    throw new Error(
      "Station Supplies tables are not set up yet. Run the station supplies migration, then refresh."
    );
  }
}

function emptyToNull(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function requireClientId() {
  const profile = await assertCapability("access_station_supplies");
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") throw new Error("Not authenticated.");
  return { profile, clientId: ctx.clientId };
}

async function originFromHeaders() {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "https";
  if (!host) return "";
  return `${proto}://${host}`;
}

function revalidateStationSupplies() {
  revalidatePath("/station-supplies");
  revalidatePath("/reports/station-supplies-restock");
}

export async function createStationSupplyItem(input: {
  name: string;
  barcode?: string;
  unit?: string;
  notes?: string;
}): Promise<StationSupplyItem> {
  await requireClientId();
  const name = emptyToNull(input.name);
  const providedBarcode = emptyToNull(input.barcode);
  if (!name) throw new Error("Name is required.");

  const supabase = await createSupabaseServerClient();
  const maxAttempts = providedBarcode ? 1 : 6;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const barcode = providedBarcode ?? createSupplyItemBarcode();
    const { data, error } = await supabase
      .from("station_supply_items")
      .insert({
        name,
        barcode,
        unit: input.unit?.trim() ?? "",
        notes: input.notes?.trim() ?? "",
        is_active: true,
      })
      .select(STATION_SUPPLY_ITEM_SELECT)
      .single();

    throwIfMissing(error);
    if (!error && data) {
      revalidateStationSupplies();
      return data as StationSupplyItem;
    }

    // Retry only on unique barcode collisions when we auto-generated the code.
    if (!providedBarcode && error?.code === "23505") continue;

    if (error?.code === "23505") {
      throw new Error("That barcode is already in the catalog.");
    }
    if (error) throw new Error(supabaseErrorMessage(error));
  }

  throw new Error("Could not allocate a unique barcode. Try again.");
}

export async function updateStationSupplyItem(
  id: string,
  input: {
    name: string;
    barcode: string;
    unit?: string;
    notes?: string;
    isActive?: boolean;
  }
): Promise<StationSupplyItem> {
  await requireClientId();
  const name = emptyToNull(input.name);
  const barcode = emptyToNull(input.barcode);
  if (!name) throw new Error("Name is required.");
  if (!barcode) throw new Error("Barcode is required.");

  const patch: Record<string, unknown> = {
    name,
    barcode,
    unit: input.unit?.trim() ?? "",
    notes: input.notes?.trim() ?? "",
  };
  if (input.isActive != null) patch.is_active = input.isActive;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_items")
    .update(patch)
    .eq("id", id)
    .select(STATION_SUPPLY_ITEM_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
  return data as StationSupplyItem;
}

export async function deleteStationSupplyItem(id: string) {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("station_supply_items").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
}

export async function createStationSupplyDevice(input: {
  name: string;
  locationId: string;
}): Promise<{ device: StationSupplyDevice; token: string; url: string }> {
  await requireClientId();
  const name = emptyToNull(input.name);
  const locationId = emptyToNull(input.locationId);
  if (!name) throw new Error("Name is required.");
  if (!locationId) throw new Error("Choose a station.");

  const token = createDeviceToken();
  const tokenKey = normalizeDeviceToken(token);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_devices")
    .insert({
      name,
      location_id: locationId,
      token_hash: hashDeviceToken(tokenKey),
      token_encrypted: encryptDeviceToken(token),
      is_active: true,
    })
    .select(STATION_SUPPLY_DEVICE_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  const origin = await originFromHeaders();
  revalidateStationSupplies();
  return {
    device: toPublicStationSupplyDevice(data as StationSupplyDeviceRow),
    token,
    url: `${origin}${stationSupplyKioskPath(token)}`,
  };
}

export async function updateStationSupplyDevice(
  id: string,
  input: {
    name: string;
    locationId: string;
    isActive?: boolean;
  }
): Promise<StationSupplyDevice> {
  await requireClientId();
  const name = emptyToNull(input.name);
  const locationId = emptyToNull(input.locationId);
  if (!name) throw new Error("Name is required.");
  if (!locationId) throw new Error("Choose a station.");

  const patch: Record<string, unknown> = {
    name,
    location_id: locationId,
  };
  if (input.isActive != null) patch.is_active = input.isActive;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_devices")
    .update(patch)
    .eq("id", id)
    .select(STATION_SUPPLY_DEVICE_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
  return toPublicStationSupplyDevice(data as StationSupplyDeviceRow);
}

export async function rotateStationSupplyDeviceToken(
  id: string
): Promise<{ token: string; url: string }> {
  await requireClientId();
  const token = createDeviceToken();
  const tokenKey = normalizeDeviceToken(token);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("station_supply_devices")
    .update({
      token_hash: hashDeviceToken(tokenKey),
      token_encrypted: encryptDeviceToken(token),
    })
    .eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  const origin = await originFromHeaders();
  revalidateStationSupplies();
  return { token, url: `${origin}${stationSupplyKioskPath(token)}` };
}

/** Re-show the existing kiosk URL without rotating (invalidating) the tablet bookmark. */
export async function revealStationSupplyDeviceUrl(id: string): Promise<{ url: string }> {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_devices")
    .select("token_encrypted")
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  const encrypted = (data as { token_encrypted?: string } | null)?.token_encrypted?.trim() ?? "";
  if (!encrypted) {
    throw new Error("No recoverable URL yet. Rotate once to enable Show URL, then bookmark that link.");
  }

  const token = decryptDeviceToken(encrypted);
  const origin = await originFromHeaders();
  // Legacy long tokens still open under /s/...; new codes are short Crockford groups.
  return { url: `${origin}${stationSupplyKioskPath(token)}` };
}

export async function deleteStationSupplyDevice(id: string) {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("station_supply_devices").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
}

export async function fulfillStationSupplyRequest(id: string): Promise<StationSupplyRequest> {
  const { profile } = await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_requests")
    .update({
      status: "fulfilled",
      fulfilled_at: new Date().toISOString(),
      fulfilled_by: profile.id,
    })
    .eq("id", id)
    .eq("status", "open")
    .select(STATION_SUPPLY_REQUEST_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
  return data as StationSupplyRequest;
}

/** Clear the running needs list for a station (all open requests at that location). */
export async function clearStationSupplyNeeds(locationId: string): Promise<number> {
  const { profile } = await requireClientId();
  const trimmed = locationId.trim();
  if (!trimmed) throw new Error("Station is required.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_requests")
    .update({
      status: "fulfilled",
      fulfilled_at: new Date().toISOString(),
      fulfilled_by: profile.id,
    })
    .eq("location_id", trimmed)
    .eq("status", "open")
    .select("id");

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
  return (data ?? []).length;
}

export async function reopenStationSupplyRequest(id: string): Promise<StationSupplyRequest> {
  await requireClientId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("station_supply_requests")
    .update({
      status: "open",
      fulfilled_at: null,
      fulfilled_by: null,
    })
    .eq("id", id)
    .select(STATION_SUPPLY_REQUEST_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  revalidateStationSupplies();
  return data as StationSupplyRequest;
}
