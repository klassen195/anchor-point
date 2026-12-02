import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { STATION_LOGOS_BUCKET } from "@/lib/locations-types";

/** Signed URL for a location logo path (authenticated client). */
export async function getLocationLogoSignedUrl(
  storagePath: string | null | undefined,
  expiresInSeconds = 60 * 60
): Promise<string | null> {
  if (!storagePath?.trim()) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from(STATION_LOGOS_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Signed URL via service role — for public kiosk pages. */
export async function getLocationLogoSignedUrlService(
  storagePath: string | null | undefined,
  expiresInSeconds = 60 * 60 * 12
): Promise<string | null> {
  if (!storagePath?.trim()) return null;
  const admin = createSupabaseServiceClient();
  const { data, error } = await admin.storage
    .from(STATION_LOGOS_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
