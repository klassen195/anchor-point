export type Location = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  include_in_shift_plan: boolean;
  notes: string;
  logo_storage_path: string | null;
  logo_file_name: string | null;
  logo_mime_type: string | null;
  logo_updated_at: string | null;
};

export const LOCATION_SELECT =
  "id, created_at, updated_at, name, sort_order, is_active, include_in_shift_plan, notes, logo_storage_path, logo_file_name, logo_mime_type, logo_updated_at";

/** Seeded defaults; used only when the locations table is not yet migrated. */
export const DEFAULT_LOCATION_NAMES = [
  "Station 1",
  "Station 2",
  "Station 3",
  "Station 4",
  "Station 5",
] as const;

export const STATION_LOGOS_BUCKET = "station-logos";

export const STATION_LOGO_ACCEPT = "image/jpeg,image/png,image/webp";

export const STATION_LOGO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type StationLogoMimeType = (typeof STATION_LOGO_MIME_TYPES)[number];

export function isStationLogoMimeType(value: string): value is StationLogoMimeType {
  return (STATION_LOGO_MIME_TYPES as readonly string[]).includes(value);
}

export function buildStationLogoStoragePath(
  clientId: string,
  locationId: string,
  fileName: string
) {
  const safe = fileName.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  return `${clientId}/locations/${locationId}/${safe}`;
}
