import type { OrgProfile, TerminologyDict } from "@/lib/org-profiles";

export const DEFAULT_CLIENT_CODE = "CLIENT1";
export const DEFAULT_CLIENT_ID = "a0000000-0000-4000-8000-000000000001";

export type Client = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  logo_storage_path?: string | null;
  logo_file_name?: string | null;
  logo_mime_type?: string | null;
  logo_updated_at?: string | null;
  org_profile?: OrgProfile;
  terminology?: TerminologyDict | null;
  default_map_lng?: number | null;
  default_map_lat?: number | null;
  default_map_zoom?: number | null;
  timezone?: string;
  agency_display_name?: string | null;
  onboarding_completed_at?: string | null;
  onboarding_step?: string;
};

export const CLIENT_SELECT =
  "id, code, name, is_active, created_at, updated_at, org_profile, terminology, default_map_lng, default_map_lat, default_map_zoom, timezone, agency_display_name, onboarding_completed_at, onboarding_step";

/** Agency name for exports / ICS forms. */
export function clientAgencyName(client: Pick<Client, "name" | "agency_display_name"> | null | undefined) {
  return client?.agency_display_name?.trim() || client?.name?.trim() || "";
}

/** Client map center as `[lng, lat]` + zoom, or null when unset. */
export function clientMapDefaults(
  client: Pick<Client, "default_map_lng" | "default_map_lat" | "default_map_zoom"> | null | undefined
): { center: [number, number]; zoom: number | null } | null {
  if (client?.default_map_lng == null || client?.default_map_lat == null) return null;
  return {
    center: [client.default_map_lng, client.default_map_lat],
    zoom: client.default_map_zoom ?? null,
  };
}

export const CLIENT_LOGOS_BUCKET = "client-logos";

export const CLIENT_LOGO_ACCEPT = "image/jpeg,image/png,image/webp";

export const CLIENT_LOGO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type ClientLogoMimeType = (typeof CLIENT_LOGO_MIME_TYPES)[number];

export function isClientLogoMimeType(value: string): value is ClientLogoMimeType {
  return (CLIENT_LOGO_MIME_TYPES as readonly string[]).includes(value);
}

export function buildClientLogoStoragePath(clientId: string, fileName: string) {
  const safe = fileName.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  return `${clientId}/logo/${safe}`;
}

export function normalizeClientCode(code: string): string {
  return code.trim().toUpperCase();
}
