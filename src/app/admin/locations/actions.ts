"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext } from "@/lib/auth";
import { requireCapability } from "@/lib/capability-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingAssetsTable, isMissingLocationsTable, supabaseErrorMessage } from "@/lib/supabase/errors";
import {
  LOCATION_SELECT,
  STATION_LOGOS_BUCKET,
  buildStationLogoStoragePath,
  isStationLogoMimeType,
  type Location,
} from "@/lib/locations-types";

function throwIfMissing(error: { code?: string; message: string } | null) {
  if (isMissingLocationsTable(error)) {
    throw new Error(
      "Locations table is not set up yet. Run the locations migration, then refresh."
    );
  }
}

function emptyToNull(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export type LocationFormInput = {
  name: string;
  sort_order?: number;
  is_active?: boolean;
  include_in_shift_plan?: boolean;
  notes?: string;
};

export async function createLocation(input: LocationFormInput) {
  await requireCapability("manage_locations");
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");

  const supabase = await createSupabaseServerClient();

  let sortOrder = input.sort_order;
  if (sortOrder == null || Number.isNaN(sortOrder)) {
    const { data: maxRow } = await supabase
      .from("locations")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = (maxRow?.sort_order ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from("locations")
    .insert({
      name,
      sort_order: sortOrder,
      is_active: input.is_active ?? true,
      include_in_shift_plan: input.include_in_shift_plan ?? true,
      notes: input.notes?.trim() ?? "",
    })
    .select(LOCATION_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidatePath("/admin");
  revalidatePath("/admin/locations");
  revalidatePath("/assets");
  revalidatePath("/assets/apparatus");
  revalidatePath("/assets/new");
  revalidatePath("/shift-plan", "layout");
  return data as Location;
}

export async function updateLocation(id: string, input: LocationFormInput) {
  await requireCapability("manage_locations");
  const name = emptyToNull(input.name);
  if (!name) throw new Error("Name is required.");

  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("locations")
    .select(LOCATION_SELECT)
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Location not found.");

  const previous = existing as Location;
  const nextName = name;

  const { data, error } = await supabase
    .from("locations")
    .update({
      name: nextName,
      sort_order: input.sort_order ?? previous.sort_order,
      is_active: input.is_active ?? previous.is_active,
      include_in_shift_plan: input.include_in_shift_plan ?? previous.include_in_shift_plan,
      notes: input.notes?.trim() ?? previous.notes,
    })
    .eq("id", id)
    .select(LOCATION_SELECT)
    .single();

  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  if (previous.name !== nextName) {
    const { error: assetsError } = await supabase
      .from("assets")
      .update({ station: nextName })
      .eq("station", previous.name);
    if (assetsError && !isMissingAssetsTable(assetsError)) {
      throw new Error(supabaseErrorMessage(assetsError));
    }
  }

  revalidatePath("/admin");
  revalidatePath("/admin/locations");
  revalidatePath("/assets");
  revalidatePath("/assets/apparatus");
  revalidatePath("/assets/new");
  revalidatePath("/shift-plan", "layout");
  return data as Location;
}

export async function deleteLocation(id: string) {
  await requireCapability("manage_locations");
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("locations")
    .select(LOCATION_SELECT)
    .eq("id", id)
    .maybeSingle();

  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Location not found.");

  const location = existing as Location;

  const { count, error: countError } = await supabase
    .from("assets")
    .select("id", { count: "exact", head: true })
    .eq("station", location.name);

  if (countError) throw new Error(supabaseErrorMessage(countError));
  if ((count ?? 0) > 0) {
    throw new Error(
      `Cannot delete "${location.name}" while ${count} asset${count === 1 ? "" : "s"} still use it. Deactivate it instead, or reassign those assets.`
    );
  }

  const { error } = await supabase.from("locations").delete().eq("id", id);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidatePath("/admin");
  revalidatePath("/admin/locations");
  revalidatePath("/assets");
  revalidatePath("/assets/apparatus");
  revalidatePath("/assets/new");
  revalidatePath("/shift-plan", "layout");
}

export async function reorderLocations(input: { locationIds: string[] }) {
  await requireCapability("manage_locations");
  if (input.locationIds.length === 0) return;

  const supabase = await createSupabaseServerClient();

  for (const [index, id] of input.locationIds.entries()) {
    const { error } = await supabase
      .from("locations")
      .update({ sort_order: index + 1 })
      .eq("id", id);
    throwIfMissing(error);
    if (error) throw new Error(supabaseErrorMessage(error));
  }

  revalidatePath("/admin");
  revalidatePath("/admin/locations");
  revalidatePath("/assets");
  revalidatePath("/assets/apparatus");
  revalidatePath("/assets/new");
  revalidatePath("/shift-plan", "layout");
}

export async function prepareLocationLogoUpload(input: {
  locationId: string;
  fileName: string;
  mimeType: string;
}): Promise<{ storagePath: string }> {
  await requireCapability("manage_locations");
  const ctx = await getAuthContext();
  if (ctx.kind !== "authenticated") throw new Error("Not authenticated.");

  if (!isStationLogoMimeType(input.mimeType)) {
    throw new Error("Logo must be a JPEG, PNG, or WebP image.");
  }

  const locationId = input.locationId.trim();
  if (!locationId) throw new Error("Location is required.");

  const fileName = input.fileName.trim() || "logo.png";
  const storagePath = buildStationLogoStoragePath(ctx.clientId, locationId, fileName);
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from("locations")
    .select("id, logo_storage_path")
    .eq("id", locationId)
    .maybeSingle();
  throwIfMissing(existingError);
  if (existingError) throw new Error(supabaseErrorMessage(existingError));
  if (!existing) throw new Error("Location not found.");

  const previousPath = (existing as { logo_storage_path: string | null }).logo_storage_path;
  if (previousPath && previousPath !== storagePath) {
    await supabase.storage.from(STATION_LOGOS_BUCKET).remove([previousPath]);
  }

  const { error } = await supabase
    .from("locations")
    .update({
      logo_storage_path: storagePath,
      logo_file_name: fileName,
      logo_mime_type: input.mimeType,
      logo_updated_at: new Date().toISOString(),
    })
    .eq("id", locationId);
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));

  revalidatePath("/admin/locations");
  revalidatePath("/station-supplies");
  return { storagePath };
}

export async function removeLocationLogo(locationId: string) {
  await requireCapability("manage_locations");
  const id = locationId.trim();
  if (!id) throw new Error("Location is required.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("locations")
    .select("id, logo_storage_path")
    .eq("id", id)
    .maybeSingle();
  throwIfMissing(error);
  if (error) throw new Error(supabaseErrorMessage(error));
  if (!data) throw new Error("Location not found.");

  const path = (data as { logo_storage_path: string | null }).logo_storage_path;
  if (path) {
    await supabase.storage.from(STATION_LOGOS_BUCKET).remove([path]);
  }

  const { error: updateError } = await supabase
    .from("locations")
    .update({
      logo_storage_path: null,
      logo_file_name: null,
      logo_mime_type: null,
      logo_updated_at: null,
    })
    .eq("id", id);
  throwIfMissing(updateError);
  if (updateError) throw new Error(supabaseErrorMessage(updateError));

  revalidatePath("/admin/locations");
  revalidatePath("/station-supplies");
}
