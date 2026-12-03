import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_LOCATION_NAMES,
  LOCATION_SELECT,
  type Location,
} from "@/lib/locations-types";
import { isMissingLocationsTable } from "@/lib/supabase/errors";

export async function listLocations(
  supabase: SupabaseClient,
  options?: { activeOnly?: boolean; shiftPlanOnly?: boolean }
): Promise<{ rows: Location[]; error: { code?: string; message: string } | null }> {
  let query = supabase
    .from("locations")
    .select(LOCATION_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (options?.activeOnly) {
    query = query.eq("is_active", true);
  }
  if (options?.shiftPlanOnly) {
    query = query.eq("include_in_shift_plan", true);
  }

  const { data, error } = await query;
  if (isMissingLocationsTable(error)) {
    return {
      rows: DEFAULT_LOCATION_NAMES.map((name, index) => ({
        id: `fallback-${index + 1}`,
        created_at: "",
        updated_at: "",
        name,
        sort_order: index + 1,
        is_active: true,
        include_in_shift_plan: true,
        notes: "",
        logo_storage_path: null,
        logo_file_name: null,
        logo_mime_type: null,
        logo_updated_at: null,
      })),
      error: null,
    };
  }
  if (error) return { rows: [], error };
  return { rows: (data ?? []) as Location[], error: null };
}

export function locationNames(locations: Location[]) {
  return locations.map((location) => location.name);
}
